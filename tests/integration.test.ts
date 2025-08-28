/**
 * Integration tests for OpenWeatherMap API connection
 * Tests real API connectivity and responses
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { createApiClient } from '../src/api-client';
import { config, validateConfig } from '../src/config';

describe('OpenWeatherMap API Integration', () => {
  let apiClient: any;

  beforeAll(() => {
    // Validate configuration
    validateConfig();
    
    // Create API client
    apiClient = createApiClient();
  });

  describe('API Connectivity', () => {
    it('should connect to OpenWeatherMap API with valid credentials', async () => {
      // Test with a known city
      const response = await apiClient.get('/weather', {
        params: { q: 'London,uk' }
      });

      expect(response.status).toBe(200);
      expect(response.data).toBeDefined();
      expect(response.data.name).toBe('London');
      expect(response.data.sys.country).toBe('GB');
      expect(response.data.coord).toBeDefined();
      expect(response.data.weather).toBeInstanceOf(Array);
      expect(response.data.main).toBeDefined();
      expect(response.data.main.temp).toBeDefined();
    }, 10000);

    it('should handle city not found errors correctly', async () => {
      await expect(
        apiClient.get('/weather', {
          params: { q: 'InvalidCityName12345' }
        })
      ).rejects.toMatchObject({
        name: 'OpenWeatherError',
        code: 404,
        message: expect.stringContaining('not found')
      });
    }, 10000);

    it('should fetch weather by coordinates', async () => {
      const response = await apiClient.get('/weather', {
        params: { 
          lat: 51.5074,  // London coordinates
          lon: -0.1278
        }
      });

      expect(response.status).toBe(200);
      expect(response.data).toBeDefined();
      expect(response.data.coord.lat).toBeCloseTo(51.5074, 1);
      expect(response.data.coord.lon).toBeCloseTo(-0.1278, 1);
    }, 10000);

    it('should fetch weather with units parameter', async () => {
      const response = await apiClient.get('/weather', {
        params: { 
          q: 'New York',
          units: 'metric'
        }
      });

      expect(response.status).toBe(200);
      expect(response.data).toBeDefined();
      // In metric units, temperature should be reasonable for Earth weather
      expect(response.data.main.temp).toBeGreaterThan(-60);
      expect(response.data.main.temp).toBeLessThan(60);
    }, 10000);
  });

  describe('Rate Limiting', () => {
    it('should handle multiple requests within rate limits', async () => {
      const cities = ['Paris', 'Tokyo', 'Berlin', 'Madrid', 'Rome'];
      
      const promises = cities.map(city => 
        apiClient.get('/weather', { params: { q: city } })
      );

      const responses = await Promise.all(promises);
      
      expect(responses).toHaveLength(5);
      responses.forEach(response => {
        expect(response.status).toBe(200);
        expect(response.data).toBeDefined();
      });
    }, 15000);
  });

  describe('API Configuration', () => {
    it('should have valid API configuration', () => {
      expect(config.apiKey).toBeDefined();
      expect(config.apiKey).not.toBe('');
      expect(config.baseUrl).toContain('openweathermap.org');
      expect(config.geoUrl).toContain('openweathermap.org');
      expect(config.oneCallUrl).toContain('openweathermap.org');
    });

    it('should include API key in requests', async () => {
      // Make a request and verify it succeeds (which means API key was included)
      const response = await apiClient.get('/weather', {
        params: { q: 'London' }
      });

      expect(response.status).toBe(200);
      // The API key is included via interceptor, so a successful response confirms it
    }, 10000);
  });

  describe('Response Structure', () => {
    it('should return complete weather data structure', async () => {
      const response = await apiClient.get('/weather', {
        params: { q: 'London' }
      });

      const data = response.data;
      
      // Check all expected fields
      expect(data).toHaveProperty('coord');
      expect(data.coord).toHaveProperty('lat');
      expect(data.coord).toHaveProperty('lon');
      
      expect(data).toHaveProperty('weather');
      expect(data.weather[0]).toHaveProperty('id');
      expect(data.weather[0]).toHaveProperty('main');
      expect(data.weather[0]).toHaveProperty('description');
      expect(data.weather[0]).toHaveProperty('icon');
      
      expect(data).toHaveProperty('main');
      expect(data.main).toHaveProperty('temp');
      expect(data.main).toHaveProperty('feels_like');
      expect(data.main).toHaveProperty('pressure');
      expect(data.main).toHaveProperty('humidity');
      
      expect(data).toHaveProperty('wind');
      expect(data.wind).toHaveProperty('speed');
      
      expect(data).toHaveProperty('sys');
      expect(data.sys).toHaveProperty('country');
      
      expect(data).toHaveProperty('name');
      expect(data).toHaveProperty('dt');
      expect(data).toHaveProperty('id');
    }, 10000);
  });
});