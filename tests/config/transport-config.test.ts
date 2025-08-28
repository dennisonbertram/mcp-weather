/**
 * Tests for Transport Configuration System
 * Following strict TDD methodology - RED phase
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { TransportConfig, ConfigurationManager } from '../../src/config/transport-config.js';

describe('Transport Configuration System', () => {
  let originalEnv: NodeJS.ProcessEnv;
  let originalArgv: string[];

  beforeEach(() => {
    // Save original environment and argv
    originalEnv = { ...process.env };
    originalArgv = [...process.argv];
    // Clear environment for tests
    process.env = {};
    process.argv = ['node', 'index.js'];
    // Clear module cache to force fresh imports
    vi.resetModules();
  });

  afterEach(() => {
    // Restore original environment and argv
    process.env = originalEnv;
    process.argv = originalArgv;
    vi.restoreAllMocks();
  });

  describe('ConfigurationManager', () => {
    it('should load default stdio configuration when no transport specified', async () => {
      // This test should FAIL initially (RED phase)
      const { ConfigurationManager } = await import('../../src/config/transport-config.js');
      const manager = new ConfigurationManager();
      
      const config = manager.getConfig();
      expect(config.transport.type).toBe('stdio');
      expect(config.session.maxSessions).toBe(100);
      expect(config.rateLimit.enabled).toBe(false);
    });

    it('should detect HTTP transport from command line arguments', async () => {
      // This test should FAIL initially (RED phase)
      process.argv = ['node', 'index.js', '--http'];
      
      const { ConfigurationManager } = await import('../../src/config/transport-config.js');
      const manager = new ConfigurationManager();
      
      const config = manager.getTransportConfig();
      expect(config.type).toBe('http');
      if (config.type === 'http') {
        expect(config.port).toBe(3000);
        expect(config.host).toBe('0.0.0.0');
      }
    });

    it('should detect SSE transport from command line arguments', async () => {
      // This test should FAIL initially (RED phase)
      process.argv = ['node', 'index.js', '--sse'];
      
      const { ConfigurationManager } = await import('../../src/config/transport-config.js');
      const manager = new ConfigurationManager();
      
      const config = manager.getTransportConfig();
      expect(config.type).toBe('sse');
      if (config.type === 'sse') {
        expect(config.port).toBe(3001);
        expect(config.endpoint).toBe('/sse');
      }
    });

    it('should load configuration from environment variables', async () => {
      // This test should FAIL initially (RED phase)
      process.env.MCP_TRANSPORT = 'http';
      process.env.MCP_HTTP_PORT = '8080';
      process.env.MCP_HTTP_HOST = 'localhost';
      process.env.MCP_CORS_ORIGINS = 'http://localhost:3000,http://localhost:3001';
      process.env.OPENWEATHER_API_KEY = 'test-api-key';
      
      const { ConfigurationManager } = await import('../../src/config/transport-config.js');
      const manager = new ConfigurationManager();
      
      const config = manager.getConfig();
      expect(config.transport.type).toBe('http');
      if (config.transport.type === 'http') {
        expect(config.transport.port).toBe(8080);
        expect(config.transport.host).toBe('localhost');
        expect(config.transport.cors.origins).toEqual(['http://localhost:3000', 'http://localhost:3001']);
      }
      expect(config.weather.apiKey).toBe('test-api-key');
    });

    it('should validate required configuration fields', async () => {
      // This test should FAIL initially (RED phase)
      const { ConfigurationManager } = await import('../../src/config/transport-config.js');
      const manager = new ConfigurationManager();
      
      // Should throw because no API key is set
      expect(() => manager.validateConfig()).toThrow('OpenWeather API key is required');
    });

    it('should validate API key authentication configuration', async () => {
      // This test should FAIL initially (RED phase)
      process.env.OPENWEATHER_API_KEY = 'test-api-key';
      process.env.MCP_AUTH_ENABLED = 'true';
      process.env.MCP_AUTH_TYPE = 'apikey';
      // No API keys provided
      
      const { ConfigurationManager } = await import('../../src/config/transport-config.js');
      const manager = new ConfigurationManager();
      
      expect(() => manager.validateConfig()).toThrow('API keys required when auth type is apikey');
    });

    it('should validate JWT authentication configuration', async () => {
      // This test should FAIL initially (RED phase)
      process.env.OPENWEATHER_API_KEY = 'test-api-key';
      process.env.MCP_AUTH_ENABLED = 'true';
      process.env.MCP_AUTH_TYPE = 'jwt';
      // No JWT secret provided
      
      const { ConfigurationManager } = await import('../../src/config/transport-config.js');
      const manager = new ConfigurationManager();
      
      expect(() => manager.validateConfig()).toThrow('JWT secret required when auth type is jwt');
    });

    it('should load configuration from JSON file if exists', async () => {
      // This test should FAIL initially (RED phase)
      const configFile = {
        transport: {
          type: 'http',
          port: 4000,
          host: '127.0.0.1'
        },
        session: {
          maxSessions: 200
        },
        rateLimit: {
          enabled: true,
          windowMs: 30000,
          maxRequests: 50
        },
        auth: {
          enabled: false,
          type: 'none'
        },
        logging: {
          level: 'debug',
          format: 'pretty'
        },
        weather: {
          apiKey: 'file-api-key',
          baseUrl: 'https://api.openweathermap.org/data/2.5'
        }
      };
      
      // Mock file system using dynamic import and mocking
      const fsMock = {
        existsSync: vi.fn().mockReturnValue(true),
        readFileSync: vi.fn().mockReturnValue(JSON.stringify(configFile))
      };
      
      vi.doMock('fs', () => fsMock);
      
      const { ConfigurationManager } = await import('../../src/config/transport-config.js');
      const manager = new ConfigurationManager();
      
      const config = manager.getConfig();
      expect(config.transport.type).toBe('http');
      if (config.transport.type === 'http') {
        expect(config.transport.port).toBe(4000);
        expect(config.transport.host).toBe('127.0.0.1');
      }
      expect(config.session.maxSessions).toBe(200);
      expect(config.rateLimit.enabled).toBe(true);
      expect(config.weather.apiKey).toBe('file-api-key');
      
      vi.doUnmock('fs');
    });

    it('should provide singleton instance', async () => {
      // This test should FAIL initially (RED phase)
      const { configManager } = await import('../../src/config/transport-config.js');
      const { configManager: secondImport } = await import('../../src/config/transport-config.js');
      
      expect(configManager).toBe(secondImport);
    });

    it('should save configuration to file', async () => {
      // This test should FAIL initially (RED phase)
      process.env.OPENWEATHER_API_KEY = 'test-api-key';
      
      const fsMock = {
        existsSync: vi.fn().mockReturnValue(false),
        readFileSync: vi.fn(),
        writeFileSync: vi.fn()
      };
      
      vi.doMock('fs', () => fsMock);
      
      const { ConfigurationManager } = await import('../../src/config/transport-config.js');
      const manager = new ConfigurationManager();
      
      manager.saveConfig('./test-config.json');
      
      expect(fsMock.writeFileSync).toHaveBeenCalledWith(
        './test-config.json',
        expect.stringContaining('"transport"')
      );
      
      vi.doUnmock('fs');
    });

    it('should handle session configuration from environment', async () => {
      // This test should FAIL initially (RED phase)
      process.env.MCP_MAX_SESSIONS = '500';
      process.env.MCP_SESSION_TIMEOUT = '7200000';
      process.env.MCP_INACTIVITY_TIMEOUT = '900000';
      process.env.OPENWEATHER_API_KEY = 'test-api-key';
      
      const { ConfigurationManager } = await import('../../src/config/transport-config.js');
      const manager = new ConfigurationManager();
      
      const sessionConfig = manager.getSessionConfig();
      expect(sessionConfig.maxSessions).toBe(500);
      expect(sessionConfig.sessionTimeout).toBe(7200000);
      expect(sessionConfig.inactivityTimeout).toBe(900000);
    });

    it('should handle rate limit configuration from environment', async () => {
      // This test should FAIL initially (RED phase)
      process.env.MCP_RATE_LIMIT = 'true';
      process.env.MCP_RATE_LIMIT_WINDOW = '30000';
      process.env.MCP_RATE_LIMIT_MAX = '200';
      process.env.OPENWEATHER_API_KEY = 'test-api-key';
      
      const { ConfigurationManager } = await import('../../src/config/transport-config.js');
      const manager = new ConfigurationManager();
      
      const rateLimitConfig = manager.getRateLimitConfig();
      expect(rateLimitConfig.enabled).toBe(true);
      expect(rateLimitConfig.windowMs).toBe(30000);
      expect(rateLimitConfig.maxRequests).toBe(200);
    });

    it('should handle compression configuration for HTTP transport', async () => {
      // This test should FAIL initially (RED phase)
      process.env.MCP_TRANSPORT = 'http';
      process.env.MCP_COMPRESSION = 'false';
      process.env.OPENWEATHER_API_KEY = 'test-api-key';
      
      const { ConfigurationManager } = await import('../../src/config/transport-config.js');
      const manager = new ConfigurationManager();
      
      const config = manager.getTransportConfig();
      if (config.type === 'http') {
        expect(config.compression.enabled).toBe(false);
      }
    });

    it('should handle security configuration for HTTP transport', async () => {
      // This test should FAIL initially (RED phase)
      process.env.MCP_TRANSPORT = 'http';
      process.env.MCP_ENABLE_HELMET = 'false';
      process.env.MCP_ENABLE_DNS_PROTECTION = 'true';
      process.env.MCP_ALLOWED_HOSTS = 'localhost,127.0.0.1,example.com';
      process.env.OPENWEATHER_API_KEY = 'test-api-key';
      
      const { ConfigurationManager } = await import('../../src/config/transport-config.js');
      const manager = new ConfigurationManager();
      
      const config = manager.getTransportConfig();
      if (config.type === 'http') {
        expect(config.security.enableHelmet).toBe(false);
        expect(config.security.enableDnsProtection).toBe(true);
        expect(config.security.allowedHosts).toEqual(['localhost', '127.0.0.1', 'example.com']);
      }
    });

    it('should throw error when configuration not loaded', async () => {
      // This test should FAIL initially (RED phase)
      const { ConfigurationManager } = await import('../../src/config/transport-config.js');
      const manager = new ConfigurationManager();
      
      // Force config to be undefined by accessing internals
      (manager as any).config = undefined;
      
      expect(() => manager.getConfig()).toThrow('Configuration not loaded');
    });
  });
});