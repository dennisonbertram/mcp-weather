/**
 * Security Middleware for MCP Weather Server
 * Provides authentication, rate limiting, and security protection
 */

import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { configManager } from '../config/transport-config.js';
import { createLogger } from '../logger.js';
import crypto from 'crypto';

const logger = createLogger({ namespace: 'security-middleware' });

// Extend Request type for authentication
export interface AuthenticatedRequest extends Request {
  auth?: {
    type: 'apikey' | 'jwt' | 'none';
    userId?: string;
    apiKey?: string;
    permissions?: string[];
  };
}

/**
 * API Key Authentication Middleware
 * Validates API keys from headers
 */
export function apiKeyAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  try {
    const authConfig = configManager.getAuthConfig();
    
    if (!authConfig.enabled || authConfig.type !== 'apikey') {
      req.auth = { type: 'none' };
      return next();
    }
    
    const apiKey = (req.headers['x-api-key'] as string) || 
                   req.headers['authorization']?.replace('Bearer ', '');
    
    if (!apiKey) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'API key required'
      });
      return;
    }
    
    // Validate API key
    if (!authConfig.apiKeys?.includes(apiKey)) {
      logger.warn('Invalid API key attempt', {
        apiKey: apiKey.substring(0, 8) + '...',
        ip: req.ip
      });
      res.status(403).json({
        error: 'Forbidden',
        message: 'Invalid API key'
      });
      return;
    }
    
    req.auth = {
      type: 'apikey',
      apiKey,
      userId: crypto.createHash('sha256').update(apiKey).digest('hex')
    };
    
    next();
  } catch (error) {
    logger.error('Error in API key authentication', { error });
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Authentication error'
    });
  }
}

/**
 * JWT Authentication Middleware
 * Validates JWT tokens from Authorization header
 */
export function jwtAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  try {
    const authConfig = configManager.getAuthConfig();
    
    if (!authConfig.enabled || authConfig.type !== 'jwt') {
      req.auth = { type: 'none' };
      return next();
    }
    
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'JWT token required'
      });
      return;
    }
    
    try {
      const decoded = jwt.verify(token, authConfig.jwtSecret!) as any;
      
      req.auth = {
        type: 'jwt',
        userId: decoded.sub || decoded.userId,
        permissions: decoded.permissions || []
      };
      
      next();
    } catch (error: any) {
      logger.warn('Invalid JWT token', {
        error: error.message,
        ip: req.ip
      });
      res.status(403).json({
        error: 'Forbidden',
        message: 'Invalid or expired token'
      });
    }
  } catch (error) {
    logger.error('Error in JWT authentication', { error });
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Authentication error'
    });
  }
}

/**
 * Combined Authentication Middleware
 * Routes to appropriate auth method based on configuration
 */
export function authenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authConfig = configManager.getAuthConfig();
  
  if (!authConfig.enabled) {
    req.auth = { type: 'none' };
    return next();
  }
  
  switch (authConfig.type) {
    case 'apikey':
      return apiKeyAuth(req, res, next);
    case 'jwt':
      return jwtAuth(req, res, next);
    default:
      req.auth = { type: 'none' };
      next();
  }
}

/**
 * Rate Limiting Middleware Factory
 * Creates rate limiter based on configuration
 */
export function createRateLimiter(): any {
  const config = configManager.getRateLimitConfig();
  
  if (!config.enabled) {
    return (req: Request, res: Response, next: NextFunction) => next();
  }
  
  return rateLimit({
    windowMs: config.windowMs,
    max: config.maxRequests,
    skipSuccessfulRequests: config.skipSuccessfulRequests,
    keyGenerator: (req: Request) => {
      switch (config.keyGenerator) {
        case 'session':
          return (req.headers['mcp-session-id'] as string) || 
                 (req.headers['x-connection-id'] as string) || 
                 req.ip!;
        case 'ip':
        default:
          return req.ip!;
      }
    },
    handler: (req: Request, res: Response) => {
      logger.warn('Rate limit exceeded', {
        ip: req.ip,
        path: req.path
      });
      res.status(429).json({
        error: 'Too Many Requests',
        message: 'Rate limit exceeded',
        retryAfter: Math.ceil(config.windowMs / 1000)
      });
    }
  });
}

/**
 * DNS Rebinding Protection Middleware
 * Prevents DNS rebinding attacks by validating Host header
 */
export function dnsRebindingProtection(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  try {
    const config = configManager.getTransportConfig();
    
    if (config.type !== 'http' || !(config as any).security?.enableDnsProtection) {
      return next();
    }
    
    const host = req.headers.host?.split(':')[0];
    const allowedHosts = (config as any).security?.allowedHosts || ['localhost', '127.0.0.1'];
    
    if (!host || !allowedHosts.includes(host)) {
      logger.warn('DNS rebinding attack blocked', {
        host,
        ip: req.ip
      });
      res.status(403).json({
        error: 'Forbidden',
        message: 'Invalid host header'
      });
      return;
    }
    
    next();
  } catch (error) {
    logger.error('Error in DNS protection', { error });
    next(); // Continue on error to not break the application
  }
}

/**
 * Security Headers Middleware
 * Adds security headers to all responses
 */
export function securityHeaders(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Add security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  
  // Remove fingerprinting headers
  res.removeHeader('X-Powered-By');
  
  next();
}

/**
 * Request Validation Middleware
 * Validates request structure for JSON-RPC endpoints
 */
export function validateRequest(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Validate JSON-RPC structure for MCP endpoints
  if (req.path === '/mcp' && req.method === 'POST') {
    if (!req.body || typeof req.body !== 'object') {
      res.status(400).json({
        jsonrpc: '2.0',
        error: {
          code: -32700,
          message: 'Parse error'
        },
        id: null
      });
      return;
    }
    
    if (!req.body.jsonrpc || req.body.jsonrpc !== '2.0') {
      res.status(400).json({
        jsonrpc: '2.0',
        error: {
          code: -32600,
          message: 'Invalid request'
        },
        id: req.body.id || null
      });
      return;
    }
  }
  
  next();
}

/**
 * Audit Logging Middleware
 * Logs all requests with metadata for security auditing
 */
export function auditLog(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const startTime = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    
    logger.info('Request processed', {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration,
      ip: req.ip,
      auth: req.auth?.type,
      userId: req.auth?.userId,
      sessionId: req.headers['mcp-session-id'] || 
                 req.headers['x-connection-id']
    });
  });
  
  next();
}

/**
 * Combined Security Middleware Stack
 * Returns array of all security middleware in proper order
 */
export function createSecurityStack(): any[] {
  return [
    securityHeaders,
    dnsRebindingProtection,
    createRateLimiter(),
    authenticate,
    validateRequest,
    auditLog
  ];
}