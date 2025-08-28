/**
 * Tests for configuration module
 * Validates environment variable loading and configuration structure
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { config, validateConfig, loadConfig } from '../src/config';

describe('Configuration Module', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    // Reset modules and environment for each test
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('loadConfig', () => {
    it('should load configuration from environment variables', () => {
      // Arrange
      process.env.OPENWEATHER_API_KEY = 'test-api-key-123';
      process.env.OPENWEATHER_BASE_URL = 'https://test.api.com';
      process.env.OPENWEATHER_GEO_URL = 'https://test.geo.com';
      process.env.OPENWEATHER_ONECALL_URL = 'https://test.onecall.com';
      process.env.RATE_LIMIT_CALLS = '30';
      process.env.RATE_LIMIT_WINDOW = '30000';
      process.env.DEBUG = 'true';

      // Act
      const config = loadConfig();

      // Assert
      expect(config.apiKey).toBe('test-api-key-123');
      expect(config.baseUrl).toBe('https://test.api.com');
      expect(config.geoUrl).toBe('https://test.geo.com');
      expect(config.oneCallUrl).toBe('https://test.onecall.com');
      expect(config.rateLimits.calls).toBe(30);
      expect(config.rateLimits.window).toBe(30000);
      expect(config.debug).toBe(true);
    });

    it('should use default values when environment variables are not set', () => {
      // Arrange
      process.env.OPENWEATHER_API_KEY = 'test-key';
      delete process.env.OPENWEATHER_BASE_URL;
      delete process.env.RATE_LIMIT_CALLS;

      // Act
      const config = loadConfig();

      // Assert
      expect(config.baseUrl).toBe('https://api.openweathermap.org/data/2.5');
      expect(config.geoUrl).toBe('https://api.openweathermap.org/geo/1.0');
      expect(config.oneCallUrl).toBe('https://api.openweathermap.org/data/3.0');
      expect(config.rateLimits.calls).toBe(60);
      expect(config.rateLimits.window).toBe(60000);
      expect(config.debug).toBe(false);
    });
  });

  describe('validateConfig', () => {
    it('should throw error when API key is missing', () => {
      // Arrange
      delete process.env.OPENWEATHER_API_KEY;

      // Act & Assert
      expect(() => validateConfig()).toThrow('OPENWEATHER_API_KEY environment variable is required');
    });

    it('should throw error when API key is empty', () => {
      // Arrange
      process.env.OPENWEATHER_API_KEY = '';

      // Act & Assert
      expect(() => validateConfig()).toThrow('OPENWEATHER_API_KEY environment variable is required');
    });

    it('should not throw error when API key is present', () => {
      // Arrange
      process.env.OPENWEATHER_API_KEY = 'valid-key';

      // Act & Assert
      expect(() => validateConfig()).not.toThrow();
    });

    it('should validate rate limit values are positive integers', () => {
      // Arrange
      process.env.OPENWEATHER_API_KEY = 'test-key';
      process.env.RATE_LIMIT_CALLS = '-5';

      // Act
      const config = loadConfig();

      // Assert - should use default when invalid
      expect(config.rateLimits.calls).toBe(60);
    });
  });

  describe('config object', () => {
    it('should expose configuration as a frozen object', () => {
      // Arrange
      process.env.OPENWEATHER_API_KEY = 'test-key';

      // Act
      const testConfig = config;

      // Assert
      expect(Object.isFrozen(testConfig)).toBe(true);
      expect(() => {
        // @ts-expect-error - Testing runtime immutability
        testConfig.apiKey = 'modified';
      }).toThrow();
    });

    it('should have nested objects frozen as well', () => {
      // Arrange
      process.env.OPENWEATHER_API_KEY = 'test-key';

      // Act
      const testConfig = config;

      // Assert
      expect(Object.isFrozen(testConfig.rateLimits)).toBe(true);
      expect(() => {
        // @ts-expect-error - Testing runtime immutability
        testConfig.rateLimits.calls = 999;
      }).toThrow();
    });
  });
});