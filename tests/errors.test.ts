/**
 * Tests for error handling module
 * Validates custom error classes and error code mapping
 */

import { describe, it, expect } from 'vitest';
import { 
  OpenWeatherError, 
  ERROR_CODES, 
  createErrorFromResponse,
  isRetryableError,
  formatErrorForMCP
} from '../src/errors';

describe('Error Handling Module', () => {
  describe('OpenWeatherError', () => {
    it('should create error with message, code, and details', () => {
      // Arrange
      const message = 'API key is invalid';
      const code = 401;
      const details = { endpoint: '/weather', params: { q: 'London' } };

      // Act
      const error = new OpenWeatherError(message, code, details);

      // Assert
      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(OpenWeatherError);
      expect(error.message).toBe(message);
      expect(error.code).toBe(code);
      expect(error.details).toEqual(details);
      expect(error.name).toBe('OpenWeatherError');
    });

    it('should have proper stack trace', () => {
      // Act
      const error = new OpenWeatherError('Test error', 500);

      // Assert
      expect(error.stack).toBeDefined();
      expect(error.stack).toContain('OpenWeatherError');
      expect(error.stack).toContain('Test error');
    });
  });

  describe('ERROR_CODES', () => {
    it('should map common HTTP error codes to user-friendly messages', () => {
      expect(ERROR_CODES[401]).toBe('Invalid API key');
      expect(ERROR_CODES[404]).toBe('Location not found');
      expect(ERROR_CODES[429]).toBe('Rate limit exceeded');
      expect(ERROR_CODES[500]).toBe('OpenWeatherMap API error');
      expect(ERROR_CODES[503]).toBe('Service temporarily unavailable');
    });

    it('should provide default message for unknown codes', () => {
      expect(ERROR_CODES[418] || 'Unknown error').toBe('Unknown error');
    });
  });

  describe('createErrorFromResponse', () => {
    it('should create error from axios error response', () => {
      // Arrange
      const axiosError = {
        response: {
          status: 404,
          statusText: 'Not Found',
          data: {
            cod: '404',
            message: 'city not found'
          }
        },
        config: {
          url: '/weather',
          params: { q: 'InvalidCity' }
        }
      };

      // Act
      const error = createErrorFromResponse(axiosError);

      // Assert
      expect(error).toBeInstanceOf(OpenWeatherError);
      expect(error.code).toBe(404);
      expect(error.message).toBe('Location not found: city not found');
      expect(error.details).toEqual({
        endpoint: '/weather',
        params: { q: 'InvalidCity' },
        response: { cod: '404', message: 'city not found' }
      });
    });

    it('should handle network errors without response', () => {
      // Arrange
      const networkError = {
        message: 'Network Error',
        code: 'ECONNREFUSED',
        config: {
          url: '/weather'
        }
      };

      // Act
      const error = createErrorFromResponse(networkError);

      // Assert
      expect(error).toBeInstanceOf(OpenWeatherError);
      expect(error.code).toBe('NETWORK_ERROR');
      expect(error.message).toContain('Network Error');
    });

    it('should handle timeout errors', () => {
      // Arrange
      const timeoutError = {
        code: 'ECONNABORTED',
        message: 'timeout of 5000ms exceeded',
        config: {
          url: '/forecast'
        }
      };

      // Act
      const error = createErrorFromResponse(timeoutError);

      // Assert
      expect(error).toBeInstanceOf(OpenWeatherError);
      expect(error.code).toBe('TIMEOUT');
      expect(error.message).toContain('Request timeout');
    });
  });

  describe('isRetryableError', () => {
    it('should identify retryable errors', () => {
      expect(isRetryableError(new OpenWeatherError('', 429))).toBe(true); // Rate limit
      expect(isRetryableError(new OpenWeatherError('', 503))).toBe(true); // Service unavailable
      expect(isRetryableError(new OpenWeatherError('', 502))).toBe(true); // Bad gateway
      expect(isRetryableError(new OpenWeatherError('', 'TIMEOUT'))).toBe(true); // Timeout
      expect(isRetryableError(new OpenWeatherError('', 'NETWORK_ERROR'))).toBe(true); // Network
    });

    it('should identify non-retryable errors', () => {
      expect(isRetryableError(new OpenWeatherError('', 401))).toBe(false); // Auth error
      expect(isRetryableError(new OpenWeatherError('', 404))).toBe(false); // Not found
      expect(isRetryableError(new OpenWeatherError('', 400))).toBe(false); // Bad request
    });
  });

  describe('formatErrorForMCP', () => {
    it('should format error for MCP protocol response', () => {
      // Arrange
      const error = new OpenWeatherError('City not found', 404, {
        endpoint: '/weather',
        city: 'InvalidCity'
      });

      // Act
      const formatted = formatErrorForMCP(error);

      // Assert
      expect(formatted).toEqual({
        code: -32603,
        message: 'OpenWeatherMap API error: City not found',
        data: {
          type: 'OpenWeatherError',
          details: {
            statusCode: 404,
            endpoint: '/weather',
            city: 'InvalidCity'
          }
        }
      });
    });

    it('should handle regular errors', () => {
      // Arrange
      const error = new Error('Generic error');

      // Act
      const formatted = formatErrorForMCP(error);

      // Assert
      expect(formatted).toEqual({
        code: -32603,
        message: 'Internal error: Generic error',
        data: {
          type: 'Error'
        }
      });
    });
  });
});