/**
 * Tests for logging module
 * Validates structured logging with different levels
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createLogger, Logger, LogLevel } from '../src/logger';

describe('Logger Module', () => {
  let consoleLogSpy: any;
  let consoleWarnSpy: any;
  let consoleErrorSpy: any;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    // Mock console methods
    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    
    originalEnv = process.env;
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = originalEnv;
  });

  describe('createLogger', () => {
    it('should create logger with default options', () => {
      const logger = createLogger();
      
      expect(logger).toBeDefined();
      expect(logger.debug).toBeDefined();
      expect(logger.info).toBeDefined();
      expect(logger.warn).toBeDefined();
      expect(logger.error).toBeDefined();
    });

    it('should respect custom namespace', () => {
      const logger = createLogger({ namespace: 'api-client' });
      logger.info('Test message');
      
      const logCall = consoleLogSpy.mock.calls[0][0];
      const parsed = JSON.parse(logCall);
      expect(parsed.namespace).toBe('api-client');
    });
  });

  describe('Log Levels', () => {
    it('should not log debug messages when debug is false', () => {
      process.env.DEBUG = 'false';
      const logger = createLogger();
      
      logger.debug('Debug message');
      
      expect(consoleLogSpy).not.toHaveBeenCalled();
    });

    it('should log debug messages when debug is true', () => {
      process.env.DEBUG = 'true';
      const logger = createLogger();
      
      logger.debug('Debug message');
      
      expect(consoleLogSpy).toHaveBeenCalledTimes(1);
      const logCall = consoleLogSpy.mock.calls[0][0];
      const parsed = JSON.parse(logCall);
      expect(parsed.level).toBe('debug');
      expect(parsed.message).toBe('Debug message');
    });

    it('should always log info messages', () => {
      const logger = createLogger();
      
      logger.info('Info message');
      
      expect(consoleLogSpy).toHaveBeenCalledTimes(1);
      const logCall = consoleLogSpy.mock.calls[0][0];
      const parsed = JSON.parse(logCall);
      expect(parsed.level).toBe('info');
    });

    it('should log warnings to console.warn', () => {
      const logger = createLogger();
      
      logger.warn('Warning message');
      
      expect(consoleWarnSpy).toHaveBeenCalledTimes(1);
      const logCall = consoleWarnSpy.mock.calls[0][0];
      const parsed = JSON.parse(logCall);
      expect(parsed.level).toBe('warn');
    });

    it('should log errors to console.error', () => {
      const logger = createLogger();
      
      logger.error('Error message');
      
      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
      const logCall = consoleErrorSpy.mock.calls[0][0];
      const parsed = JSON.parse(logCall);
      expect(parsed.level).toBe('error');
    });
  });

  describe('Structured Logging', () => {
    it('should include timestamp in logs', () => {
      const logger = createLogger();
      const before = Date.now();
      
      logger.info('Test');
      
      const after = Date.now();
      const logCall = consoleLogSpy.mock.calls[0][0];
      const parsed = JSON.parse(logCall);
      
      expect(parsed.timestamp).toBeDefined();
      const logTime = new Date(parsed.timestamp).getTime();
      expect(logTime).toBeGreaterThanOrEqual(before);
      expect(logTime).toBeLessThanOrEqual(after);
    });

    it('should include metadata in logs', () => {
      const logger = createLogger();
      
      logger.info('User action', { 
        userId: '123', 
        action: 'weather_query',
        city: 'London' 
      });
      
      const logCall = consoleLogSpy.mock.calls[0][0];
      const parsed = JSON.parse(logCall);
      
      expect(parsed.metadata).toEqual({
        userId: '123',
        action: 'weather_query',
        city: 'London'
      });
    });

    it('should handle error objects properly', () => {
      const logger = createLogger();
      const error = new Error('Test error');
      error.stack = 'Error: Test error\n    at test.js:1:1';
      
      logger.error('Operation failed', { error });
      
      const logCall = consoleErrorSpy.mock.calls[0][0];
      const parsed = JSON.parse(logCall);
      
      expect(parsed.metadata.error).toEqual({
        message: 'Test error',
        name: 'Error',
        stack: expect.stringContaining('Test error')
      });
    });
  });

  describe('Log Filtering', () => {
    it('should filter logs by minimum level', () => {
      const logger = createLogger({ minLevel: LogLevel.WARN });
      
      logger.debug('Debug');
      logger.info('Info');
      logger.warn('Warning');
      logger.error('Error');
      
      expect(consoleLogSpy).not.toHaveBeenCalled();
      expect(consoleWarnSpy).toHaveBeenCalledTimes(1);
      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    });

    it('should respect LOG_LEVEL environment variable', () => {
      process.env.LOG_LEVEL = 'error';
      const logger = createLogger();
      
      logger.debug('Debug');
      logger.info('Info');
      logger.warn('Warning');
      logger.error('Error');
      
      expect(consoleLogSpy).not.toHaveBeenCalled();
      expect(consoleWarnSpy).not.toHaveBeenCalled();
      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('Performance', () => {
    it('should not serialize data when log level is filtered', () => {
      const logger = createLogger({ minLevel: LogLevel.ERROR });
      
      const expensiveObject = {
        get data() {
          throw new Error('Should not be accessed');
        }
      };
      
      // Should not throw because debug is filtered out
      expect(() => {
        logger.debug('Debug', expensiveObject);
      }).not.toThrow();
    });
  });
});