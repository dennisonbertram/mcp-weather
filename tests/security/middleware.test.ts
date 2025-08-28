/**
 * Tests for Security Middleware
 * Following strict TDD methodology - RED phase
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import type { AuthenticatedRequest } from '../../src/security/middleware.js';

describe('Security Middleware', () => {
  let req: Partial<AuthenticatedRequest>;
  let res: Partial<Response>;
  let next: NextFunction;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    process.env = {};
    
    // Reset modules to ensure fresh imports
    vi.resetModules();
    
    // Create mock request
    req = {
      headers: {},
      path: '/test',
      method: 'POST',
      ip: '127.0.0.1',
      body: {}
    };
    
    // Create mock response
    res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
      setHeader: vi.fn().mockReturnThis(),
      removeHeader: vi.fn().mockReturnThis(),
      on: vi.fn(),
      statusCode: 200
    };
    
    // Create mock next function
    next = vi.fn();
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  describe('API Key Authentication', () => {
    it('should authenticate with valid API key in header', async () => {
      // This test should FAIL initially (RED phase)
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_AUTH_ENABLED = 'true';
      process.env.MCP_AUTH_TYPE = 'apikey';
      process.env.MCP_API_KEYS = 'valid-key-1,valid-key-2';
      
      req.headers = { 'x-api-key': 'valid-key-1' };
      
      const { apiKeyAuth } = await import('../../src/security/middleware.js');
      apiKeyAuth(req as AuthenticatedRequest, res as Response, next);
      
      expect(next).toHaveBeenCalled();
      expect(req.auth).toBeDefined();
      expect(req.auth?.type).toBe('apikey');
      expect(req.auth?.apiKey).toBe('valid-key-1');
    });

    it('should reject invalid API key', async () => {
      // This test should FAIL initially (RED phase)
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_AUTH_ENABLED = 'true';
      process.env.MCP_AUTH_TYPE = 'apikey';
      process.env.MCP_API_KEYS = 'valid-key-1,valid-key-2';
      
      req.headers = { 'x-api-key': 'invalid-key' };
      
      const { apiKeyAuth } = await import('../../src/security/middleware.js');
      apiKeyAuth(req as AuthenticatedRequest, res as Response, next);
      
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        error: 'Forbidden',
        message: 'Invalid API key'
      });
      expect(next).not.toHaveBeenCalled();
    });

    it('should reject missing API key when auth is enabled', async () => {
      // This test should FAIL initially (RED phase)
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_AUTH_ENABLED = 'true';
      process.env.MCP_AUTH_TYPE = 'apikey';
      process.env.MCP_API_KEYS = 'valid-key-1';
      
      const { apiKeyAuth } = await import('../../src/security/middleware.js');
      apiKeyAuth(req as AuthenticatedRequest, res as Response, next);
      
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({
        error: 'Unauthorized',
        message: 'API key required'
      });
      expect(next).not.toHaveBeenCalled();
    });

    it('should skip auth when disabled', async () => {
      // This test should FAIL initially (RED phase)
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_AUTH_ENABLED = 'false';
      
      const { apiKeyAuth } = await import('../../src/security/middleware.js');
      apiKeyAuth(req as AuthenticatedRequest, res as Response, next);
      
      expect(next).toHaveBeenCalled();
      expect(req.auth?.type).toBe('none');
    });
  });

  describe('JWT Authentication', () => {
    it('should authenticate with valid JWT token', async () => {
      // This test should FAIL initially (RED phase)
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_AUTH_ENABLED = 'true';
      process.env.MCP_AUTH_TYPE = 'jwt';
      process.env.MCP_JWT_SECRET = 'test-secret';
      
      // Create a valid JWT token (this would normally be created by jsonwebtoken)
      const jwt = await import('jsonwebtoken');
      const token = jwt.sign({ sub: 'user-123', permissions: ['read', 'write'] }, 'test-secret');
      
      req.headers = { authorization: `Bearer ${token}` };
      
      const { jwtAuth } = await import('../../src/security/middleware.js');
      jwtAuth(req as AuthenticatedRequest, res as Response, next);
      
      expect(next).toHaveBeenCalled();
      expect(req.auth).toBeDefined();
      expect(req.auth?.type).toBe('jwt');
      expect(req.auth?.userId).toBe('user-123');
      expect(req.auth?.permissions).toEqual(['read', 'write']);
    });

    it('should reject invalid JWT token', async () => {
      // This test should FAIL initially (RED phase)
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_AUTH_ENABLED = 'true';
      process.env.MCP_AUTH_TYPE = 'jwt';
      process.env.MCP_JWT_SECRET = 'test-secret';
      
      req.headers = { authorization: 'Bearer invalid-token' };
      
      const { jwtAuth } = await import('../../src/security/middleware.js');
      jwtAuth(req as AuthenticatedRequest, res as Response, next);
      
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        error: 'Forbidden',
        message: 'Invalid or expired token'
      });
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('Rate Limiting', () => {
    it('should create rate limiter when enabled', async () => {
      // This test should FAIL initially (RED phase)
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_RATE_LIMIT = 'true';
      process.env.MCP_RATE_LIMIT_WINDOW = '60000';
      process.env.MCP_RATE_LIMIT_MAX = '10';
      
      const { createRateLimiter } = await import('../../src/security/middleware.js');
      const limiter = createRateLimiter();
      
      expect(limiter).toBeDefined();
      expect(typeof limiter).toBe('function');
    });

    it('should pass through when rate limiting disabled', async () => {
      // This test should FAIL initially (RED phase)
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_RATE_LIMIT = 'false';
      
      const { createRateLimiter } = await import('../../src/security/middleware.js');
      const limiter = createRateLimiter();
      
      limiter(req as Request, res as Response, next);
      expect(next).toHaveBeenCalled();
    });
  });

  describe('DNS Rebinding Protection', () => {
    it('should block invalid host headers', async () => {
      // This test should FAIL initially (RED phase)
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_TRANSPORT = 'http';
      process.env.MCP_ENABLE_DNS_PROTECTION = 'true';
      process.env.MCP_ALLOWED_HOSTS = 'localhost,127.0.0.1';
      
      req.headers = { host: 'evil.com' };
      
      const { dnsRebindingProtection } = await import('../../src/security/middleware.js');
      dnsRebindingProtection(req as Request, res as Response, next);
      
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        error: 'Forbidden',
        message: 'Invalid host header'
      });
      expect(next).not.toHaveBeenCalled();
    });

    it('should allow valid host headers', async () => {
      // This test should FAIL initially (RED phase)
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_TRANSPORT = 'http';
      process.env.MCP_ENABLE_DNS_PROTECTION = 'true';
      process.env.MCP_ALLOWED_HOSTS = 'localhost,127.0.0.1';
      
      req.headers = { host: 'localhost:3000' };
      
      const { dnsRebindingProtection } = await import('../../src/security/middleware.js');
      dnsRebindingProtection(req as Request, res as Response, next);
      
      expect(next).toHaveBeenCalled();
      expect(res.status).not.toHaveBeenCalled();
    });
  });

  describe('Security Headers', () => {
    it('should add security headers to response', async () => {
      // This test should FAIL initially (RED phase)
      const { securityHeaders } = await import('../../src/security/middleware.js');
      securityHeaders(req as Request, res as Response, next);
      
      expect(res.setHeader).toHaveBeenCalledWith('X-Content-Type-Options', 'nosniff');
      expect(res.setHeader).toHaveBeenCalledWith('X-Frame-Options', 'DENY');
      expect(res.setHeader).toHaveBeenCalledWith('X-XSS-Protection', '1; mode=block');
      expect(res.setHeader).toHaveBeenCalledWith('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      expect(res.removeHeader).toHaveBeenCalledWith('X-Powered-By');
      expect(next).toHaveBeenCalled();
    });
  });

  describe('Request Validation', () => {
    it('should validate JSON-RPC structure for MCP endpoints', async () => {
      // This test should FAIL initially (RED phase)
      req.path = '/mcp';
      req.method = 'POST';
      req.body = {
        jsonrpc: '2.0',
        method: 'test',
        id: 1
      };
      
      const { validateRequest } = await import('../../src/security/middleware.js');
      validateRequest(req as Request, res as Response, next);
      
      expect(next).toHaveBeenCalled();
      expect(res.status).not.toHaveBeenCalled();
    });

    it('should reject invalid JSON-RPC requests', async () => {
      // This test should FAIL initially (RED phase)
      req.path = '/mcp';
      req.method = 'POST';
      req.body = {
        method: 'test',
        id: 1
      };
      
      const { validateRequest } = await import('../../src/security/middleware.js');
      validateRequest(req as Request, res as Response, next);
      
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        jsonrpc: '2.0',
        error: {
          code: -32600,
          message: 'Invalid request'
        },
        id: 1
      });
      expect(next).not.toHaveBeenCalled();
    });

    it('should reject requests with missing body', async () => {
      // This test should FAIL initially (RED phase)
      req.path = '/mcp';
      req.method = 'POST';
      req.body = null;
      
      const { validateRequest } = await import('../../src/security/middleware.js');
      validateRequest(req as Request, res as Response, next);
      
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        jsonrpc: '2.0',
        error: {
          code: -32700,
          message: 'Parse error'
        },
        id: null
      });
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('Security Stack', () => {
    it('should create complete security middleware stack', async () => {
      // This test should FAIL initially (RED phase)
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      
      const { createSecurityStack } = await import('../../src/security/middleware.js');
      const stack = createSecurityStack();
      
      expect(Array.isArray(stack)).toBe(true);
      expect(stack.length).toBeGreaterThan(0);
      stack.forEach(middleware => {
        expect(typeof middleware).toBe('function');
      });
    });
  });

  describe('Audit Logging', () => {
    it('should log request details', async () => {
      // This test should FAIL initially (RED phase)
      req.method = 'POST';
      req.path = '/test';
      req.ip = '192.168.1.1';
      req.headers = { 'mcp-session-id': 'session-123' };
      (req as AuthenticatedRequest).auth = { type: 'apikey', userId: 'user-456' };
      
      const { auditLog } = await import('../../src/security/middleware.js');
      
      // Mock the response 'finish' event
      res.on = vi.fn((event, callback) => {
        if (event === 'finish') {
          callback();
        }
      });
      
      auditLog(req as AuthenticatedRequest, res as Response, next);
      
      expect(next).toHaveBeenCalled();
      expect(res.on).toHaveBeenCalledWith('finish', expect.any(Function));
    });
  });
});