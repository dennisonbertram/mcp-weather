#!/usr/bin/env node

/**
 * JavaScript HTTP Client Example
 * Demonstrates how to interact with the OpenWeatherMap MCP Server via HTTP transport
 */

class WeatherHttpClient {
  constructor(baseUrl = 'http://localhost:3000', sessionId = null) {
    this.baseUrl = baseUrl;
    this.sessionId = sessionId || `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    this.requestId = 1;
  }

  async request(method, params = {}) {
    const payload = {
      jsonrpc: '2.0',
      id: this.requestId++,
      method,
      params
    };

    const response = await fetch(`${this.baseUrl}/mcp`, {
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

    return response.json();
  }

  async healthCheck() {
    const response = await fetch(`${this.baseUrl}/health`);
    return response.json();
  }

  // Convenient wrapper methods
  async listTools() {
    return this.request('tools/list');
  }

  async callTool(name, arguments = {}) {
    return this.request('tools/call', { name, arguments });
  }

  async listResources() {
    return this.request('resources/list');
  }

  async readResource(uri) {
    return this.request('resources/read', { uri });
  }

  // Weather-specific convenience methods
  async getCurrentWeather(location) {
    return this.callTool('get_current_weather', { location });
  }

  async getForecast(location) {
    return this.callTool('get_5day_forecast', { location });
  }

  async getAirQuality(lat, lon) {
    return this.callTool('get_air_pollution', { lat, lon });
  }

  async geocode(location) {
    return this.callTool('geocode_location', { location });
  }

  // SSE connection for real-time updates (if server supports it)
  subscribeToUpdates(callback) {
    const eventSource = new EventSource(`${this.baseUrl}/mcp`, {
      headers: {
        'mcp-session-id': this.sessionId
      }
    });

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        callback(data);
      } catch (error) {
        console.error('Failed to parse SSE data:', error);
      }
    };

    eventSource.onerror = (error) => {
      console.error('SSE error:', error);
    };

    return eventSource;
  }
}

// Example usage and testing
async function main() {
  const client = new WeatherHttpClient();

  try {
    console.log('🌦️ OpenWeatherMap MCP HTTP Client Example');
    console.log('=========================================\n');

    // Health check
    console.log('1. Checking server health...');
    const health = await client.healthCheck();
    console.log('Health status:', health);
    console.log();

    // List available tools
    console.log('2. Listing available tools...');
    const tools = await client.listTools();
    console.log('Available tools:', tools.result?.tools?.map(t => t.name) || 'None');
    console.log();

    // Get current weather for London
    console.log('3. Getting current weather for London...');
    const londonWeather = await client.getCurrentWeather('London');
    console.log('London weather:', JSON.stringify(londonWeather.result, null, 2));
    console.log();

    // Get forecast for Tokyo
    console.log('4. Getting 5-day forecast for Tokyo...');
    const tokyoForecast = await client.getForecast('Tokyo');
    console.log('Tokyo forecast (first entry):', 
      JSON.stringify(tokyoForecast.result?.forecast?.[0], null, 2));
    console.log();

    // Geocode a location
    console.log('5. Geocoding "New York"...');
    const nyCoords = await client.geocode('New York');
    console.log('New York coordinates:', JSON.stringify(nyCoords.result, null, 2));
    console.log();

    // Get air quality if we have coordinates
    if (nyCoords.result?.length > 0) {
      const { lat, lon } = nyCoords.result[0];
      console.log('6. Getting air quality for New York...');
      const airQuality = await client.getAirQuality(lat, lon);
      console.log('New York air quality:', JSON.stringify(airQuality.result, null, 2));
      console.log();
    }

    // List resources
    console.log('7. Listing available resources...');
    const resources = await client.listResources();
    console.log('Available resources:', 
      resources.result?.resources?.map(r => r.name) || 'None');
    console.log();

    // Read a resource
    if (resources.result?.resources?.length > 0) {
      const firstResource = resources.result.resources[0];
      console.log(`8. Reading resource "${firstResource.name}"...`);
      const resourceContent = await client.readResource(firstResource.uri);
      console.log('Resource content preview:', 
        JSON.stringify(resourceContent.result, null, 2).substring(0, 200) + '...');
    }

  } catch (error) {
    console.error('Error:', error.message);
    console.error('Make sure the MCP server is running on HTTP transport:');
    console.error('  npm run start:http');
  }
}

// Batch operations example
async function batchExample() {
  const client = new WeatherHttpClient();
  
  console.log('\n🚀 Batch Operations Example');
  console.log('===========================\n');

  const locations = ['London', 'Paris', 'Tokyo', 'New York'];
  
  try {
    // Get weather for multiple locations concurrently
    console.log('Getting weather for multiple cities...');
    const weatherPromises = locations.map(location => 
      client.getCurrentWeather(location)
        .then(result => ({ location, weather: result.result }))
        .catch(error => ({ location, error: error.message }))
    );

    const results = await Promise.all(weatherPromises);
    
    results.forEach(({ location, weather, error }) => {
      if (error) {
        console.log(`❌ ${location}: ${error}`);
      } else {
        console.log(`✅ ${location}: ${weather.temperature?.current}°C, ${weather.condition?.description}`);
      }
    });

  } catch (error) {
    console.error('Batch error:', error);
  }
}

// Performance test example
async function performanceTest() {
  const client = new WeatherHttpClient();
  
  console.log('\n⚡ Performance Test');
  console.log('==================\n');

  const iterations = 10;
  const startTime = Date.now();

  try {
    for (let i = 0; i < iterations; i++) {
      await client.getCurrentWeather('London');
      process.stdout.write('.');
    }
    
    const endTime = Date.now();
    const totalTime = endTime - startTime;
    const avgTime = totalTime / iterations;

    console.log(`\n\nCompleted ${iterations} requests in ${totalTime}ms`);
    console.log(`Average response time: ${avgTime.toFixed(2)}ms`);
    console.log(`Requests per second: ${(1000 / avgTime).toFixed(2)}`);

  } catch (error) {
    console.error('Performance test error:', error);
  }
}

// Run examples if this is the main module
if (import.meta.url === `file://${process.argv[1]}`) {
  main()
    .then(() => batchExample())
    .then(() => performanceTest())
    .catch(console.error);
}

export { WeatherHttpClient };