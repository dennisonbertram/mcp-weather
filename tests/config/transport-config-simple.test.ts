/**
 * Simple tests for Transport Configuration without complex mocking
 * These tests focus on core functionality
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ConfigurationManager } from '../../src/config/transport-config.js';

describe('Transport Configuration (Simple Tests)', () => {
  let originalEnv: NodeJS.ProcessEnv;
  let originalArgv: string[];

  beforeEach(() => {
    originalEnv = { ...process.env };
    originalArgv = [...process.argv];
    process.env = {};
    process.argv = ['node', 'index.js'];
  });

  afterEach(() => {
    process.env = originalEnv;
    process.argv = originalArgv;
  });

  it('should validate that empty API key throws error', () => {
    const manager = new ConfigurationManager();
    expect(() => manager.validateConfig()).toThrow('OpenWeather API key is required');
  });

  it('should validate API key authentication configuration', () => {
    process.env.OPENWEATHER_API_KEY = 'test-api-key';
    process.env.MCP_AUTH_ENABLED = 'true';
    process.env.MCP_AUTH_TYPE = 'apikey';
    
    const manager = new ConfigurationManager();
    expect(() => manager.validateConfig()).toThrow('API keys required when auth type is apikey');
  });

  it('should validate JWT authentication configuration', () => {
    process.env.OPENWEATHER_API_KEY = 'test-api-key';
    process.env.MCP_AUTH_ENABLED = 'true';
    process.env.MCP_AUTH_TYPE = 'jwt';
    
    const manager = new ConfigurationManager();
    expect(() => manager.validateConfig()).toThrow('JWT secret required when auth type is jwt');
  });

  it('should not throw when configuration is valid', () => {
    process.env.OPENWEATHER_API_KEY = 'test-api-key';
    
    const manager = new ConfigurationManager();
    expect(() => manager.validateConfig()).not.toThrow();
  });

  it('should detect transport from command line', () => {
    process.argv = ['node', 'index.js', '--http'];
    const manager = new ConfigurationManager();
    expect(manager.getTransportConfig().type).toBe('http');
  });

  it('should load environment variables correctly', () => {
    process.env.MCP_MAX_SESSIONS = '250';
    process.env.MCP_RATE_LIMIT = 'true';
    process.env.OPENWEATHER_API_KEY = 'test';
    
    const manager = new ConfigurationManager();
    expect(manager.getSessionConfig().maxSessions).toBe(250);
    expect(manager.getRateLimitConfig().enabled).toBe(true);
  });
});