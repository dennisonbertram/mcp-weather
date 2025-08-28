/**
 * Integration tests for Configuration and Security systems
 * Verifies that transport configuration and security middleware work together
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express, { Request, Response, NextFunction } from 'express';
import request from 'supertest';
import { ConfigurationManager } from '../../src/config/transport-config.js';
import { createSecurityStack, AuthenticatedRequest } from '../../src/security/middleware.js';

describe('Configuration and Security Integration', () => {
  let originalEnv: NodeJS.ProcessEnv;
  let app: express.Application;

  beforeEach(() => {
    originalEnv = { ...process.env };
    process.env = {};
    vi.resetModules();
    
    // Create test Express app
    app = express();
    app.use(express.json());
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  describe('Security Stack with Configuration', () => {
    it('should apply security middleware based on configuration', async () => {
      // Set up configuration
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_TRANSPORT = 'http';
      process.env.MCP_AUTH_ENABLED = 'true';
      process.env.MCP_AUTH_TYPE = 'apikey';
      process.env.MCP_API_KEYS = 'valid-key-123';
      process.env.MCP_RATE_LIMIT = 'true';
      process.env.MCP_RATE_LIMIT_WINDOW = '60000';
      process.env.MCP_RATE_LIMIT_MAX = '10';
      
      const manager = new ConfigurationManager();
      const securityStack = createSecurityStack();
      
      // Apply security stack to test app
      securityStack.forEach(middleware => {
        app.use(middleware);
      });
      
      // Add test endpoint
      app.post('/test', (req: AuthenticatedRequest, res: Response) => {
        res.json({ 
          success: true,
          auth: req.auth
        });
      });
      
      // Test with valid API key
      const response = await request(app)
        .post('/test')
        .set('X-API-Key', 'valid-key-123')
        .send({ data: 'test' });
      
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.auth.type).toBe('apikey');
      
      // Check security headers
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBe('DENY');
    });

    it('should reject requests without authentication when enabled', async () => {
      // Set up configuration
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_TRANSPORT = 'http';
      process.env.MCP_AUTH_ENABLED = 'true';
      process.env.MCP_AUTH_TYPE = 'apikey';
      process.env.MCP_API_KEYS = 'valid-key-123';
      
      const securityStack = createSecurityStack();
      
      // Apply security stack to test app
      securityStack.forEach(middleware => {
        app.use(middleware);
      });
      
      // Add test endpoint
      app.post('/test', (req: Request, res: Response) => {
        res.json({ success: true });
      });
      
      // Test without API key
      const response = await request(app)
        .post('/test')
        .send({ data: 'test' });
      
      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Unauthorized');
      expect(response.body.message).toBe('API key required');
    });

    it('should enforce rate limiting when configured', async () => {
      // Set up configuration
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_RATE_LIMIT = 'true';
      process.env.MCP_RATE_LIMIT_WINDOW = '1000'; // 1 second window
      process.env.MCP_RATE_LIMIT_MAX = '2'; // Max 2 requests
      
      const securityStack = createSecurityStack();
      
      // Apply security stack to test app
      securityStack.forEach(middleware => {
        app.use(middleware);
      });
      
      // Add test endpoint
      app.get('/test', (req: Request, res: Response) => {
        res.json({ success: true });
      });
      
      // Make requests up to the limit
      const response1 = await request(app).get('/test');
      expect(response1.status).toBe(200);
      
      const response2 = await request(app).get('/test');
      expect(response2.status).toBe(200);
      
      // This should be rate limited
      const response3 = await request(app).get('/test');
      expect(response3.status).toBe(429);
      expect(response3.body.error).toBe('Too Many Requests');
    });

    it('should validate JSON-RPC requests on MCP endpoint', async () => {
      // Set up configuration
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      
      const securityStack = createSecurityStack();
      
      // Apply security stack to test app
      securityStack.forEach(middleware => {
        app.use(middleware);
      });
      
      // Add MCP endpoint
      app.post('/mcp', (req: Request, res: Response) => {
        res.json({ jsonrpc: '2.0', result: 'success', id: req.body.id });
      });
      
      // Test valid JSON-RPC request
      const validResponse = await request(app)
        .post('/mcp')
        .send({
          jsonrpc: '2.0',
          method: 'test',
          params: {},
          id: 1
        });
      
      expect(validResponse.status).toBe(200);
      expect(validResponse.body.result).toBe('success');
      
      // Test invalid JSON-RPC request (missing jsonrpc field)
      const invalidResponse = await request(app)
        .post('/mcp')
        .send({
          method: 'test',
          params: {},
          id: 2
        });
      
      expect(invalidResponse.status).toBe(400);
      expect(invalidResponse.body.error.code).toBe(-32600);
      expect(invalidResponse.body.error.message).toBe('Invalid request');
    });

    it('should protect against DNS rebinding attacks', async () => {
      // Set up configuration
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_TRANSPORT = 'http';
      process.env.MCP_ENABLE_DNS_PROTECTION = 'true';
      process.env.MCP_ALLOWED_HOSTS = 'localhost,127.0.0.1';
      
      const securityStack = createSecurityStack();
      
      // Apply security stack to test app
      securityStack.forEach(middleware => {
        app.use(middleware);
      });
      
      // Add test endpoint
      app.get('/test', (req: Request, res: Response) => {
        res.json({ success: true });
      });
      
      // Test with invalid host
      const response = await request(app)
        .get('/test')
        .set('Host', 'evil.com');
      
      expect(response.status).toBe(403);
      expect(response.body.error).toBe('Forbidden');
      expect(response.body.message).toBe('Invalid host header');
    });
  });

  describe('Configuration Validation', () => {
    it('should validate complete security configuration', () => {
      // Set up complete configuration
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_AUTH_ENABLED = 'true';
      process.env.MCP_AUTH_TYPE = 'apikey';
      process.env.MCP_API_KEYS = 'key1,key2,key3';
      
      const manager = new ConfigurationManager();
      
      // Should not throw
      expect(() => manager.validateConfig()).not.toThrow();
      
      const authConfig = manager.getAuthConfig();
      expect(authConfig.enabled).toBe(true);
      expect(authConfig.type).toBe('apikey');
      expect(authConfig.apiKeys).toEqual(['key1', 'key2', 'key3']);
    });

    it('should validate JWT configuration', () => {
      // Set up JWT configuration
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_AUTH_ENABLED = 'true';
      process.env.MCP_AUTH_TYPE = 'jwt';
      process.env.MCP_JWT_SECRET = 'super-secret-key';
      
      const manager = new ConfigurationManager();
      
      // Should not throw
      expect(() => manager.validateConfig()).not.toThrow();
      
      const authConfig = manager.getAuthConfig();
      expect(authConfig.enabled).toBe(true);
      expect(authConfig.type).toBe('jwt');
      expect(authConfig.jwtSecret).toBe('super-secret-key');
    });
  });

  describe('Transport-specific Security', () => {
    it('should apply HTTP-specific security settings', () => {
      // Set up HTTP transport configuration
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_TRANSPORT = 'http';
      process.env.MCP_HTTP_PORT = '8080';
      process.env.MCP_CORS_ORIGINS = 'http://localhost:3000,http://localhost:3001';
      process.env.MCP_ENABLE_HELMET = 'true';
      process.env.MCP_COMPRESSION = 'true';
      
      const manager = new ConfigurationManager();
      const config = manager.getTransportConfig();
      
      expect(config.type).toBe('http');
      if (config.type === 'http') {
        expect(config.port).toBe(8080);
        expect(config.cors.origins).toEqual(['http://localhost:3000', 'http://localhost:3001']);
        expect(config.security.enableHelmet).toBe(true);
        expect(config.compression.enabled).toBe(true);
      }
    });

    it('should apply SSE-specific security settings', () => {
      // Set up SSE transport configuration
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_TRANSPORT = 'sse';
      process.env.MCP_SSE_PORT = '8081';
      process.env.MCP_SSE_KEEPALIVE_INTERVAL = '15000';
      process.env.MCP_CORS_ORIGINS = 'http://localhost:3000';
      
      const manager = new ConfigurationManager();
      const config = manager.getTransportConfig();
      
      expect(config.type).toBe('sse');
      if (config.type === 'sse') {
        expect(config.port).toBe(8081);
        expect(config.keepAlive.interval).toBe(15000);
        expect(config.cors.origins).toEqual(['http://localhost:3000']);
      }
    });
  });

  describe('Session Configuration with Security', () => {
    it('should integrate session and security configuration', () => {
      // Set up session and security configuration
      process.env.OPENWEATHER_API_KEY = 'test-weather-key';
      process.env.MCP_MAX_SESSIONS = '50';
      process.env.MCP_SESSION_TIMEOUT = '1800000';
      process.env.MCP_AUTH_ENABLED = 'true';
      process.env.MCP_AUTH_TYPE = 'apikey';
      process.env.MCP_API_KEYS = 'session-key';
      process.env.MCP_RATE_LIMIT = 'true';
      process.env.MCP_RATE_LIMIT_KEY_GENERATOR = 'session';
      
      const manager = new ConfigurationManager();
      
      const sessionConfig = manager.getSessionConfig();
      expect(sessionConfig.maxSessions).toBe(50);
      expect(sessionConfig.sessionTimeout).toBe(1800000);
      
      const rateLimitConfig = manager.getRateLimitConfig();
      expect(rateLimitConfig.keyGenerator).toBe('session');
      
      const authConfig = manager.getAuthConfig();
      expect(authConfig.enabled).toBe(true);
    });
  });
});