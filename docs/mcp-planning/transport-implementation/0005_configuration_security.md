# Task 0005: Configuration and Security

## Overview
Implement a comprehensive configuration system with transport-specific settings, security middleware, rate limiting, and authentication preparation for production deployment of the MCP server across all transport types.

## Dependencies
- **Prerequisites**: Task 0001 (Transport Abstraction) should be complete
- **Parallel Tasks**: Can work alongside 0002 (HTTP), 0003 (SSE), 0004 (Sessions)
- **Provides**: Configuration and security for all transport implementations

## Implementation Requirements

### 1. Enhanced Configuration System
Extend existing config with transport-specific settings.

**File**: `src/config/transport-config.ts`

**Implementation**:
```typescript
import { config as dotenv } from 'dotenv';
import { z } from 'zod';
import { logger } from '../logger.js';
import path from 'path';
import fs from 'fs';

// Load environment variables
dotenv();

// Transport configuration schemas
const StdioConfigSchema = z.object({
  type: z.literal('stdio'),
  buffering: z.boolean().default(false),
  encoding: z.enum(['utf8', 'ascii']).default('utf8')
});

const HttpConfigSchema = z.object({
  type: z.literal('http'),
  port: z.number().min(1).max(65535).default(3000),
  host: z.string().default('0.0.0.0'),
  cors: z.object({
    origins: z.array(z.string()).default(['*']),
    credentials: z.boolean().default(true),
    maxAge: z.number().default(86400)
  }),
  security: z.object({
    enableHelmet: z.boolean().default(true),
    enableDnsProtection: z.boolean().default(true),
    allowedHosts: z.array(z.string()).default(['localhost', '127.0.0.1']),
    trustProxy: z.boolean().default(false)
  }),
  compression: z.object({
    enabled: z.boolean().default(true),
    level: z.number().min(-1).max(9).default(6),
    threshold: z.number().default(1024)
  }),
  limits: z.object({
    requestSize: z.string().default('10mb'),
    uploadSize: z.string().default('50mb'),
    parameterLimit: z.number().default(1000)
  })
});

const SseConfigSchema = z.object({
  type: z.literal('sse'),
  port: z.number().min(1).max(65535).default(3001),
  host: z.string().default('0.0.0.0'),
  endpoint: z.string().default('/sse'),
  messageEndpoint: z.string().default('/message'),
  keepAlive: z.object({
    enabled: z.boolean().default(true),
    interval: z.number().min(1000).default(30000),
    timeout: z.number().default(120000)
  }),
  cors: z.object({
    origins: z.array(z.string()).default(['*']),
    credentials: z.boolean().default(true)
  })
});

const SessionConfigSchema = z.object({
  maxSessions: z.number().min(1).default(100),
  sessionTimeout: z.number().min(60000).default(3600000),
  inactivityTimeout: z.number().min(60000).default(1800000),
  cleanupInterval: z.number().min(10000).default(60000),
  enableMetrics: z.boolean().default(true),
  storage: z.enum(['memory', 'redis']).default('memory')
});

const RateLimitConfigSchema = z.object({
  enabled: z.boolean().default(false),
  windowMs: z.number().min(1000).default(60000),
  maxRequests: z.number().min(1).default(100),
  skipSuccessfulRequests: z.boolean().default(false),
  keyGenerator: z.enum(['ip', 'session', 'custom']).default('ip')
});

const AuthConfigSchema = z.object({
  enabled: z.boolean().default(false),
  type: z.enum(['none', 'apikey', 'jwt', 'oauth']).default('none'),
  apiKeys: z.array(z.string()).optional(),
  jwtSecret: z.string().optional(),
  oauthProvider: z.string().optional()
});

const LoggingConfigSchema = z.object({
  level: z.enum(['error', 'warn', 'info', 'debug', 'trace']).default('info'),
  format: z.enum(['json', 'text', 'pretty']).default('json'),
  transports: z.array(z.enum(['console', 'file', 'syslog'])).default(['console']),
  file: z.object({
    path: z.string().default('./logs'),
    filename: z.string().default('mcp-weather.log'),
    maxSize: z.string().default('10m'),
    maxFiles: z.number().default(5)
  }).optional()
});

// Master configuration schema
const TransportConfigSchema = z.object({
  transport: z.discriminatedUnion('type', [
    StdioConfigSchema,
    HttpConfigSchema,
    SseConfigSchema
  ]),
  session: SessionConfigSchema,
  rateLimit: RateLimitConfigSchema,
  auth: AuthConfigSchema,
  logging: LoggingConfigSchema,
  weather: z.object({
    apiKey: z.string(),
    baseUrl: z.string().url().default('https://api.openweathermap.org/data/2.5'),
    timeout: z.number().min(1000).default(10000),
    retries: z.number().min(0).default(3),
    cache: z.object({
      enabled: z.boolean().default(true),
      ttl: z.number().min(0).default(300000),
      maxSize: z.number().min(0).default(100)
    })
  })
});

export type TransportConfig = z.infer<typeof TransportConfigSchema>;

export class ConfigurationManager {
  private config?: TransportConfig;
  private configPath?: string;

  constructor() {
    this.loadConfiguration();
  }

  private loadConfiguration(): void {
    try {
      // Check for config file first
      const configFile = this.findConfigFile();
      
      if (configFile) {
        this.loadFromFile(configFile);
      } else {
        this.loadFromEnvironment();
      }
      
      logger.info('Configuration loaded successfully', {
        transport: this.config?.transport.type
      });
    } catch (error) {
      logger.error('Failed to load configuration', { error });
      throw error;
    }
  }

  private findConfigFile(): string | undefined {
    const configPaths = [
      './mcp-weather.config.json',
      './config/mcp-weather.json',
      path.join(process.env.HOME || '', '.mcp-weather/config.json')
    ];
    
    for (const configPath of configPaths) {
      if (fs.existsSync(configPath)) {
        logger.info('Found configuration file', { path: configPath });
        return configPath;
      }
    }
    
    return undefined;
  }

  private loadFromFile(filePath: string): void {
    const fileContent = fs.readFileSync(filePath, 'utf8');
    const rawConfig = JSON.parse(fileContent);
    this.config = TransportConfigSchema.parse(rawConfig);
    this.configPath = filePath;
  }

  private loadFromEnvironment(): void {
    // Detect transport type
    const transportType = this.detectTransportType();
    
    // Build configuration from environment variables
    const config: any = {
      transport: this.buildTransportConfig(transportType),
      session: this.buildSessionConfig(),
      rateLimit: this.buildRateLimitConfig(),
      auth: this.buildAuthConfig(),
      logging: this.buildLoggingConfig(),
      weather: {
        apiKey: process.env.OPENWEATHER_API_KEY || '',
        baseUrl: process.env.OPENWEATHER_BASE_URL,
        timeout: parseInt(process.env.OPENWEATHER_TIMEOUT || '10000'),
        retries: parseInt(process.env.OPENWEATHER_RETRIES || '3'),
        cache: {
          enabled: process.env.CACHE_ENABLED !== 'false',
          ttl: parseInt(process.env.CACHE_TTL || '300000'),
          maxSize: parseInt(process.env.CACHE_MAX_SIZE || '100')
        }
      }
    };
    
    this.config = TransportConfigSchema.parse(config);
  }

  private detectTransportType(): 'stdio' | 'http' | 'sse' {
    const args = process.argv;
    if (args.includes('--http')) return 'http';
    if (args.includes('--sse')) return 'sse';
    return process.env.MCP_TRANSPORT as any || 'stdio';
  }

  private buildTransportConfig(type: 'stdio' | 'http' | 'sse'): any {
    switch (type) {
      case 'http':
        return {
          type: 'http',
          port: parseInt(process.env.MCP_HTTP_PORT || '3000'),
          host: process.env.MCP_HTTP_HOST || '0.0.0.0',
          cors: {
            origins: process.env.MCP_CORS_ORIGINS?.split(',') || ['*'],
            credentials: process.env.MCP_CORS_CREDENTIALS !== 'false'
          },
          security: {
            enableHelmet: process.env.MCP_ENABLE_HELMET !== 'false',
            enableDnsProtection: process.env.MCP_ENABLE_DNS_PROTECTION !== 'false',
            allowedHosts: process.env.MCP_ALLOWED_HOSTS?.split(',') || ['localhost', '127.0.0.1']
          },
          compression: {
            enabled: process.env.MCP_COMPRESSION !== 'false'
          }
        };
      
      case 'sse':
        return {
          type: 'sse',
          port: parseInt(process.env.MCP_SSE_PORT || '3001'),
          host: process.env.MCP_SSE_HOST || '0.0.0.0',
          endpoint: process.env.MCP_SSE_ENDPOINT || '/sse',
          messageEndpoint: process.env.MCP_SSE_MESSAGE_ENDPOINT || '/message'
        };
      
      default:
        return { type: 'stdio' };
    }
  }

  private buildSessionConfig(): any {
    return {
      maxSessions: parseInt(process.env.MCP_MAX_SESSIONS || '100'),
      sessionTimeout: parseInt(process.env.MCP_SESSION_TIMEOUT || '3600000'),
      inactivityTimeout: parseInt(process.env.MCP_INACTIVITY_TIMEOUT || '1800000'),
      cleanupInterval: parseInt(process.env.MCP_CLEANUP_INTERVAL || '60000')
    };
  }

  private buildRateLimitConfig(): any {
    return {
      enabled: process.env.MCP_RATE_LIMIT === 'true',
      windowMs: parseInt(process.env.MCP_RATE_LIMIT_WINDOW || '60000'),
      maxRequests: parseInt(process.env.MCP_RATE_LIMIT_MAX || '100')
    };
  }

  private buildAuthConfig(): any {
    return {
      enabled: process.env.MCP_AUTH_ENABLED === 'true',
      type: process.env.MCP_AUTH_TYPE || 'none',
      apiKeys: process.env.MCP_API_KEYS?.split(','),
      jwtSecret: process.env.MCP_JWT_SECRET
    };
  }

  private buildLoggingConfig(): any {
    return {
      level: process.env.LOG_LEVEL || 'info',
      format: process.env.LOG_FORMAT || 'json'
    };
  }

  getConfig(): TransportConfig {
    if (!this.config) {
      throw new Error('Configuration not loaded');
    }
    return this.config;
  }

  getTransportConfig(): TransportConfig['transport'] {
    return this.getConfig().transport;
  }

  getSessionConfig(): TransportConfig['session'] {
    return this.getConfig().session;
  }

  getRateLimitConfig(): TransportConfig['rateLimit'] {
    return this.getConfig().rateLimit;
  }

  getAuthConfig(): TransportConfig['auth'] {
    return this.getConfig().auth;
  }

  validateConfig(): void {
    const config = this.getConfig();
    
    // Validate weather API key
    if (!config.weather.apiKey) {
      throw new Error('OpenWeather API key is required');
    }
    
    // Validate auth configuration
    if (config.auth.enabled) {
      switch (config.auth.type) {
        case 'apikey':
          if (!config.auth.apiKeys || config.auth.apiKeys.length === 0) {
            throw new Error('API keys required when auth type is apikey');
          }
          break;
        case 'jwt':
          if (!config.auth.jwtSecret) {
            throw new Error('JWT secret required when auth type is jwt');
          }
          break;
      }
    }
    
    logger.info('Configuration validated successfully');
  }

  saveConfig(filePath?: string): void {
    const savePath = filePath || this.configPath || './mcp-weather.config.json';
    fs.writeFileSync(savePath, JSON.stringify(this.config, null, 2));
    logger.info('Configuration saved', { path: savePath });
  }
}

// Export singleton
export const configManager = new ConfigurationManager();
```

### 2. Security Middleware
Implement security middleware for HTTP/SSE transports.

**File**: `src/security/middleware.ts`

**NPM Dependencies**:
```bash
npm install --save express-rate-limit@7.4.1 jsonwebtoken@9.0.2
npm install --save-dev @types/jsonwebtoken@9.0.8
```

**Implementation**:
```typescript
import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { configManager } from '../config/transport-config.js';
import { sessionManager } from '../sessions/manager.js';
import { logger } from '../logger.js';
import crypto from 'crypto';

// Extend Request type
export interface AuthenticatedRequest extends Request {
  auth?: {
    type: 'apikey' | 'jwt' | 'none';
    userId?: string;
    apiKey?: string;
    permissions?: string[];
  };
}

// API Key Authentication Middleware
export function apiKeyAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authConfig = configManager.getAuthConfig();
  
  if (!authConfig.enabled || authConfig.type !== 'apikey') {
    req.auth = { type: 'none' };
    return next();
  }
  
  const apiKey = req.headers['x-api-key'] as string || 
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
}

// JWT Authentication Middleware
export function jwtAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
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
}

// Combined Auth Middleware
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

// Rate Limiting Middleware Factory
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
          return req.headers['mcp-session-id'] as string || 
                 req.headers['x-connection-id'] as string || 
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

// DNS Rebinding Protection Middleware
export function dnsRebindingProtection(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const config = configManager.getTransportConfig();
  
  if (config.type !== 'http' || !config.security.enableDnsProtection) {
    return next();
  }
  
  const host = req.headers.host?.split(':')[0];
  
  if (!host || !config.security.allowedHosts.includes(host)) {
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
}

// Security Headers Middleware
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

// Request Validation Middleware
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

// Audit Logging Middleware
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

// Combined Security Middleware Stack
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
```

## Testing Strategy

### Phase 1: Unit Tests
**File**: `tests/config/transport-config.test.ts`

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { ConfigurationManager } from '../../src/config/transport-config';

describe('ConfigurationManager', () => {
  let manager: ConfigurationManager;
  
  beforeEach(() => {
    // Reset environment
    process.env = {};
    manager = new ConfigurationManager();
  });
  
  it('should load default configuration', () => {
    const config = manager.getConfig();
    expect(config.transport.type).toBe('stdio');
    expect(config.session.maxSessions).toBe(100);
  });
  
  it('should detect transport type from args', () => {
    process.argv = ['node', 'index.js', '--http'];
    manager = new ConfigurationManager();
    expect(manager.getTransportConfig().type).toBe('http');
  });
  
  it('should validate required fields', () => {
    expect(() => manager.validateConfig()).toThrow('OpenWeather API key');
  });
});
```

### Phase 2: Security Testing
Test security middleware with various attack vectors.

```bash
# Test rate limiting
for i in {1..150}; do
  curl -X POST http://localhost:3000/mcp \
    -H "Content-Type: application/json" \
    -d '{"jsonrpc":"2.0","method":"test","id":'$i'}' &
done
wait

# Test DNS rebinding protection
curl -X POST http://evil.com:3000/mcp \
  -H "Host: evil.com" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"test","id":1}'

# Test API key authentication
curl -X POST http://localhost:3000/mcp \
  -H "X-API-Key: invalid-key" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"test","id":1}'

# Test security headers
curl -I http://localhost:3000/health | grep -E "X-Content-Type|X-Frame"
```

## Success Criteria
- [ ] Configuration loads from file or environment
- [ ] Transport-specific settings applied
- [ ] Configuration validation catches errors
- [ ] Rate limiting enforces request limits
- [ ] Authentication middleware validates credentials
- [ ] DNS rebinding protection blocks attacks
- [ ] Security headers present in responses
- [ ] Audit logging tracks all requests
- [ ] Configuration can be saved to file
- [ ] All middleware integrates with transports
- [ ] Performance impact minimal (< 5ms)
- [ ] Error responses follow standards

## Completion Checklist
- [ ] ConfigurationManager implemented
- [ ] Transport configs defined
- [ ] Security middleware created
- [ ] Rate limiting functional
- [ ] Authentication working
- [ ] DNS protection active
- [ ] Audit logging enabled
- [ ] Unit tests passing
- [ ] Security tests successful
- [ ] Documentation complete
- [ ] Integration verified

## Notes for Parallel Development
- Task 0002 (HTTP) uses security middleware
- Task 0003 (SSE) applies configuration
- Task 0004 (Sessions) integrates with auth
- Task 0006 (Testing) tests security features
- Task 0007 (Docs) documents configuration