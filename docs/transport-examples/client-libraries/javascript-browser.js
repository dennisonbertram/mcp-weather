/**
 * Browser JavaScript Client for OpenWeatherMap MCP Server
 * Supports both HTTP and SSE transports with real-time capabilities
 */

class WeatherMcpClient {
  constructor(options = {}) {
    this.baseUrl = options.baseUrl || 'http://localhost:3000';
    this.sessionId = options.sessionId || this.generateSessionId();
    this.requestId = 1;
    this.timeout = options.timeout || 30000;
    this.retryAttempts = options.retryAttempts || 3;
    this.retryDelay = options.retryDelay || 1000;
    
    // SSE connection
    this.eventSource = null;
    this.sseListeners = new Map();
    
    // Configuration
    this.debug = options.debug || false;
  }

  generateSessionId() {
    return `browser-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  log(...args) {
    if (this.debug) {
      console.log('[WeatherMcpClient]', ...args);
    }
  }

  // HTTP Transport Methods
  async request(method, params = {}) {
    const payload = {
      jsonrpc: '2.0',
      id: this.requestId++,
      method,
      params
    };

    this.log('Sending request:', payload);

    const response = await this.fetchWithRetry('/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'mcp-session-id': this.sessionId
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();
    this.log('Received response:', result);

    if (result.error) {
      throw new Error(`MCP Error ${result.error.code}: ${result.error.message}`);
    }

    return result.result;
  }

  async fetchWithRetry(url, options) {
    const fullUrl = `${this.baseUrl}${url}`;
    let lastError;

    for (let attempt = 1; attempt <= this.retryAttempts; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeout);
        
        const response = await fetch(fullUrl, {
          ...options,
          signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        return response;
      } catch (error) {
        lastError = error;
        this.log(`Attempt ${attempt} failed:`, error.message);
        
        if (attempt < this.retryAttempts) {
          await this.sleep(this.retryDelay * attempt);
        }
      }
    }

    throw lastError;
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // SSE Transport Methods
  connectSSE() {
    return new Promise((resolve, reject) => {
      if (this.eventSource) {
        this.eventSource.close();
      }

      this.log('Connecting to SSE...');
      this.eventSource = new EventSource(`${this.baseUrl}/sse`, {
        headers: {
          'mcp-session-id': this.sessionId
        }
      });

      this.eventSource.onopen = () => {
        this.log('SSE connected');
        resolve();
      };

      this.eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.handleSSEMessage(data);
        } catch (error) {
          this.log('Failed to parse SSE message:', error);
        }
      };

      this.eventSource.onerror = (error) => {
        this.log('SSE error:', error);
        if (!this.eventSource || this.eventSource.readyState === EventSource.CLOSED) {
          reject(error);
        }
      };
    });
  }

  disconnectSSE() {
    if (this.eventSource) {
      this.log('Disconnecting SSE');
      this.eventSource.close();
      this.eventSource = null;
    }
  }

  handleSSEMessage(data) {
    this.log('SSE message received:', data);
    
    // Emit to listeners
    this.sseListeners.forEach((callback, event) => {
      if (event === 'message' || (data.method && event === data.method)) {
        callback(data);
      }
    });
  }

  onSSE(event, callback) {
    this.sseListeners.set(event, callback);
  }

  offSSE(event) {
    this.sseListeners.delete(event);
  }

  // Tool Methods
  async listTools() {
    return this.request('tools/list');
  }

  async callTool(name, arguments = {}) {
    return this.request('tools/call', { name, arguments });
  }

  // Weather Methods
  async getCurrentWeather(location) {
    return this.callTool('get_current_weather', { location });
  }

  async getWeatherByCoordinates(lat, lon) {
    return this.callTool('get_weather_by_coordinates', { lat, lon });
  }

  async getForecast(location) {
    return this.callTool('get_5day_forecast', { location });
  }

  async getHourlyForecast(location) {
    return this.callTool('get_hourly_forecast', { location });
  }

  async getForecastSummary(location) {
    return this.callTool('get_forecast_summary', { location });
  }

  // Geocoding Methods
  async geocode(location) {
    return this.callTool('geocode_location', { location });
  }

  async reverseGeocode(lat, lon) {
    return this.callTool('reverse_geocode', { lat, lon });
  }

  async searchCities(query) {
    return this.callTool('search_cities', { query });
  }

  // Air Quality Methods
  async getAirQuality(lat, lon) {
    return this.callTool('get_air_pollution', { lat, lon });
  }

  async getAirQualityForecast(lat, lon) {
    return this.callTool('get_air_pollution_forecast', { lat, lon });
  }

  async getAirQualityHistory(lat, lon, start, end) {
    return this.callTool('get_air_pollution_history', { lat, lon, start, end });
  }

  // One Call API Methods
  async getOneCallWeather(lat, lon) {
    return this.callTool('get_onecall_weather', { lat, lon });
  }

  async getWeatherTimemachine(lat, lon, date) {
    return this.callTool('get_weather_timemachine', { lat, lon, date });
  }

  async getWeatherDaySummary(lat, lon, date) {
    return this.callTool('get_weather_day_summary', { lat, lon, date });
  }

  // Resource Methods
  async listResources() {
    return this.request('resources/list');
  }

  async readResource(uri) {
    return this.request('resources/read', { uri });
  }

  // Utility Methods
  async healthCheck() {
    const response = await fetch(`${this.baseUrl}/health`);
    return response.json();
  }

  // High-level convenience methods
  async getCompleteWeatherInfo(location) {
    try {
      // Get current weather and coordinates
      const current = await this.getCurrentWeather(location);
      const coords = current.coordinates || [];
      
      if (coords.length < 2) {
        // Fallback: geocode to get coordinates
        const geoResult = await this.geocode(location);
        if (geoResult.length > 0) {
          coords[0] = geoResult[0].lat;
          coords[1] = geoResult[0].lon;
        }
      }

      const [lat, lon] = coords;
      
      // Get additional data in parallel
      const [forecast, airQuality] = await Promise.allSettled([
        this.getForecast(location),
        lat && lon ? this.getAirQuality(lat, lon) : Promise.resolve(null)
      ]);

      return {
        current,
        forecast: forecast.status === 'fulfilled' ? forecast.value : null,
        airQuality: airQuality.status === 'fulfilled' ? airQuality.value : null,
        location,
        coordinates: coords
      };
    } catch (error) {
      throw new Error(`Failed to get complete weather info: ${error.message}`);
    }
  }
}

// React Hook (if React is available)
if (typeof React !== 'undefined') {
  const { useState, useEffect, useRef } = React;

  function useWeather(location, options = {}) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const clientRef = useRef(null);

    useEffect(() => {
      if (!clientRef.current) {
        clientRef.current = new WeatherMcpClient(options);
      }
    }, []);

    useEffect(() => {
      if (!location) return;

      let cancelled = false;
      
      const fetchWeather = async () => {
        setLoading(true);
        setError(null);
        
        try {
          const weather = await clientRef.current.getCurrentWeather(location);
          if (!cancelled) {
            setData(weather);
          }
        } catch (err) {
          if (!cancelled) {
            setError(err.message);
          }
        } finally {
          if (!cancelled) {
            setLoading(false);
          }
        }
      };

      fetchWeather();
      
      return () => {
        cancelled = true;
      };
    }, [location]);

    const refetch = () => {
      if (location) {
        setData(null);
        setError(null);
        // Trigger re-fetch by updating a dependency
      }
    };

    return { data, loading, error, refetch, client: clientRef.current };
  }

  // Export React hook
  window.useWeather = useWeather;
}

// Export for different module systems
if (typeof module !== 'undefined' && module.exports) {
  module.exports = WeatherMcpClient;
} else if (typeof define === 'function' && define.amd) {
  define([], () => WeatherMcpClient);
} else {
  window.WeatherMcpClient = WeatherMcpClient;
}

// Example usage:
/*
const client = new WeatherMcpClient({
  baseUrl: 'http://localhost:3000',
  debug: true
});

// HTTP usage
const weather = await client.getCurrentWeather('London');

// SSE usage
await client.connectSSE();
client.onSSE('message', (data) => {
  console.log('Real-time update:', data);
});
*/