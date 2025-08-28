/**
 * Tests for API client module
 * Validates HTTP client with rate limiting and retry logic
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createApiClient, ApiClient } from '../src/api-client';
import { OpenWeatherError } from '../src/errors';
import axios from 'axios';

// Mock axios
vi.mock('axios');

describe('API Client Module', () => {
  let client: ApiClient;
  const mockApiKey = 'test-api-key-123';
  
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset environment
    process.env.OPENWEATHER_API_KEY = mockApiKey;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('createApiClient', () => {
    it('should create client with base configuration', () => {
      // Arrange
      const mockCreate = vi.fn().mockReturnValue({
        interceptors: {
          request: { use: vi.fn() },
          response: { use: vi.fn() }
        },
        get: vi.fn(),
        post: vi.fn()
      });
      (axios.create as any) = mockCreate;

      // Act
      client = createApiClient();

      // Assert
      expect(mockCreate).toHaveBeenCalledWith({
        baseURL: 'https://api.openweathermap.org/data/2.5',
        timeout: 10000,
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json'
        }
      });
    });

    it('should add API key to all requests via interceptor', async () => {
      // Arrange
      let requestInterceptor: any;
      const mockAxiosInstance = {
        interceptors: {
          request: { 
            use: vi.fn((fn) => { requestInterceptor = fn; })
          },
          response: { use: vi.fn() }
        },
        get: vi.fn().mockResolvedValue({ data: {} })
      };
      
      (axios.create as any) = vi.fn().mockReturnValue(mockAxiosInstance);

      // Act
      client = createApiClient();
      const config = await requestInterceptor({ params: {} });

      // Assert
      expect(config.params.appid).toBe(mockApiKey);
    });
  });

  describe('Rate Limiting', () => {
    it('should respect rate limits', async () => {
      // This test verifies rate limiting is enforced
      const mockAxiosInstance = {
        interceptors: {
          request: { use: vi.fn() },
          response: { use: vi.fn() }
        },
        get: vi.fn().mockResolvedValue({ data: { temp: 20 } })
      };
      
      (axios.create as any) = vi.fn().mockReturnValue(mockAxiosInstance);
      
      // Create client with strict rate limit
      client = createApiClient({
        rateLimits: {
          calls: 2,
          window: 100 // 100ms window
        }
      });

      // Act - Make multiple requests
      const start = Date.now();
      await Promise.all([
        client.get('/weather', { params: { q: 'London' } }),
        client.get('/weather', { params: { q: 'Paris' } })
      ]);
      
      // Third request should be delayed
      await client.get('/weather', { params: { q: 'Berlin' } });
      const duration = Date.now() - start;

      // Assert - Third request should have been delayed
      expect(duration).toBeGreaterThanOrEqual(100);
      expect(mockAxiosInstance.get).toHaveBeenCalledTimes(3);
    });

    it('should queue requests when rate limit is exceeded', async () => {
      // Arrange
      const mockAxiosInstance = {
        interceptors: {
          request: { use: vi.fn() },
          response: { use: vi.fn() }
        },
        get: vi.fn().mockImplementation(() => 
          new Promise(resolve => setTimeout(() => resolve({ data: {} }), 10))
        )
      };
      
      (axios.create as any) = vi.fn().mockReturnValue(mockAxiosInstance);
      
      client = createApiClient({
        rateLimits: {
          calls: 1,
          window: 50
        }
      });

      // Act - Fire multiple requests
      const requests = [
        client.get('/weather', { params: { q: 'London' } }),
        client.get('/weather', { params: { q: 'Paris' } }),
        client.get('/weather', { params: { q: 'Berlin' } })
      ];

      // Assert - All requests should complete eventually
      const results = await Promise.all(requests);
      expect(results).toHaveLength(3);
      expect(mockAxiosInstance.get).toHaveBeenCalledTimes(3);
    });
  });

  describe('Retry Logic', () => {
    it('should retry on transient failures', async () => {
      // Arrange
      const mockAxiosInstance = {
        interceptors: {
          request: { use: vi.fn() },
          response: { use: vi.fn() }
        },
        get: vi.fn()
          .mockRejectedValueOnce({ 
            response: { status: 503, data: {} },
            config: { url: '/weather' }
          })
          .mockResolvedValueOnce({ data: { temp: 20 } })
      };
      
      (axios.create as any) = vi.fn().mockReturnValue(mockAxiosInstance);
      client = createApiClient({ maxRetries: 2 });

      // Act
      const result = await client.get('/weather', { params: { q: 'London' } });

      // Assert
      expect(mockAxiosInstance.get).toHaveBeenCalledTimes(2);
      expect(result.data).toEqual({ temp: 20 });
    });

    it('should not retry on non-retryable errors', async () => {
      // Arrange
      const mockAxiosInstance = {
        interceptors: {
          request: { use: vi.fn() },
          response: { use: vi.fn() }
        },
        get: vi.fn()
          .mockRejectedValueOnce({ 
            response: { status: 401, data: { message: 'Invalid API key' } },
            config: { url: '/weather' }
          })
      };
      
      (axios.create as any) = vi.fn().mockReturnValue(mockAxiosInstance);
      client = createApiClient({ maxRetries: 3 });

      // Act & Assert
      await expect(
        client.get('/weather', { params: { q: 'London' } })
      ).rejects.toThrow(OpenWeatherError);
      
      expect(mockAxiosInstance.get).toHaveBeenCalledTimes(1);
    });

    it('should respect max retry attempts', async () => {
      // Arrange
      const mockAxiosInstance = {
        interceptors: {
          request: { use: vi.fn() },
          response: { use: vi.fn() }
        },
        get: vi.fn()
          .mockRejectedValue({ 
            response: { status: 503, data: {} },
            config: { url: '/weather' }
          })
      };
      
      (axios.create as any) = vi.fn().mockReturnValue(mockAxiosInstance);
      client = createApiClient({ maxRetries: 2 });

      // Act & Assert
      await expect(
        client.get('/weather', { params: { q: 'London' } })
      ).rejects.toThrow(OpenWeatherError);
      
      // Original + 2 retries = 3 total calls
      expect(mockAxiosInstance.get).toHaveBeenCalledTimes(3);
    });
  });

  describe('Error Handling', () => {
    it('should transform axios errors to OpenWeatherError', async () => {
      // Arrange
      const mockAxiosInstance = {
        interceptors: {
          request: { use: vi.fn() },
          response: { use: vi.fn() }
        },
        get: vi.fn().mockRejectedValue({
          response: {
            status: 404,
            data: { cod: '404', message: 'city not found' }
          },
          config: { url: '/weather', params: { q: 'InvalidCity' } }
        })
      };
      
      (axios.create as any) = vi.fn().mockReturnValue(mockAxiosInstance);
      client = createApiClient();

      // Act & Assert
      await expect(
        client.get('/weather', { params: { q: 'InvalidCity' } })
      ).rejects.toMatchObject({
        name: 'OpenWeatherError',
        code: 404,
        message: expect.stringContaining('city not found')
      });
    });
  });
});