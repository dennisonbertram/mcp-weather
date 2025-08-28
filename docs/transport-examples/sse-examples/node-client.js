#!/usr/bin/env node

/**
 * Node.js SSE Client Example
 * Demonstrates how to connect to the OpenWeatherMap MCP Server via SSE transport
 */

import EventSource from 'eventsource';
import fetch from 'node-fetch';

class WeatherSseClient {
  constructor(baseUrl = 'http://localhost:3001', sessionId = null) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.sessionId = sessionId || `node-client-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    this.requestId = 1;
    this.eventSource = null;
    this.connected = false;
  }

  async connect() {
    return new Promise((resolve, reject) => {
      console.log(`🔌 Connecting to ${this.baseUrl}/sse...`);
      console.log(`📱 Session ID: ${this.sessionId}`);
      
      // Create SSE connection
      this.eventSource = new EventSource(`${this.baseUrl}/sse`, {
        headers: {
          'mcp-session-id': this.sessionId
        }
      });

      this.eventSource.onopen = (event) => {
        console.log('✅ Connected to SSE stream');
        this.connected = true;
        resolve();
      };

      this.eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.handleMessage(data);
        } catch (error) {
          console.error('❌ Failed to parse SSE message:', event.data);
        }
      };

      this.eventSource.onerror = (error) => {
        console.error('❌ SSE error:', error);
        if (!this.connected) {
          reject(error);
        }
      };

      // Timeout after 10 seconds
      setTimeout(() => {
        if (!this.connected) {
          reject(new Error('Connection timeout'));
        }
      }, 10000);
    });
  }

  disconnect() {
    if (this.eventSource) {
      console.log('🔌 Disconnecting...');
      this.eventSource.close();
      this.eventSource = null;
      this.connected = false;
    }
  }

  handleMessage(data) {
    console.log('📨 Received message:', JSON.stringify(data, null, 2));
    
    if (data.error) {
      console.error('❌ Server error:', data.error);
      return;
    }

    if (data.result && data.id) {
      this.handleResponse(data.result, data.id);
    }
  }

  handleResponse(result, id) {
    if (result.location && result.temperature) {
      // Weather data
      console.log(`🌤️  Weather for ${result.location}:`);
      console.log(`   Temperature: ${result.temperature.current}°C (feels like ${result.temperature.feels_like}°C)`);
      console.log(`   Condition: ${result.condition.description}`);
      console.log(`   Humidity: ${result.humidity}%`);
      console.log(`   Pressure: ${result.pressure} hPa`);
      console.log(`   Wind: ${result.wind.speed} m/s`);
    } else if (result.forecast) {
      // Forecast data
      console.log(`📅 Forecast (${result.forecast.length} entries):`);
      result.forecast.slice(0, 3).forEach((entry, index) => {
        console.log(`   ${index + 1}. ${entry.datetime}: ${entry.temperature.avg}°C, ${entry.condition.description}`);
      });
    } else if (result.tools) {
      // Tools list
      console.log(`🛠️  Available tools (${result.tools.length}):`);
      result.tools.forEach(tool => {
        console.log(`   - ${tool.name}: ${tool.description}`);
      });
    } else {
      console.log(`📄 Response ${id}:`, result);
    }
  }

  async sendMessage(method, params = {}) {
    if (!this.connected) {
      throw new Error('Not connected to server');
    }

    const message = {
      jsonrpc: '2.0',
      id: this.requestId++,
      method,
      params
    };

    console.log('📤 Sending:', JSON.stringify(message, null, 2));

    // Since SSE is receive-only, send via separate HTTP request
    const response = await fetch(`${this.baseUrl}/message`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'mcp-session-id': this.sessionId
      },
      body: JSON.stringify(message)
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    return message.id;
  }

  // Convenience methods
  async listTools() {
    return this.sendMessage('tools/list');
  }

  async callTool(name, arguments = {}) {
    return this.sendMessage('tools/call', { name, arguments });
  }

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
}

// Interactive CLI interface
class InteractiveCli {
  constructor(client) {
    this.client = client;
    this.readline = require('readline').createInterface({
      input: process.stdin,
      output: process.stdout
    });
  }

  async start() {
    console.log('\n🌦️ Interactive Weather CLI');
    console.log('===========================');
    console.log('Commands:');
    console.log('  weather <location>    - Get current weather');
    console.log('  forecast <location>   - Get 5-day forecast');
    console.log('  air <location>        - Get air quality (geocodes first)');
    console.log('  tools                 - List available tools');
    console.log('  quit                  - Exit');
    console.log('');

    this.promptUser();
  }

  promptUser() {
    this.readline.question('weather> ', async (input) => {
      const [command, ...args] = input.trim().split(' ');
      const location = args.join(' ');

      try {
        switch (command.toLowerCase()) {
          case 'weather':
            if (!location) {
              console.log('Usage: weather <location>');
            } else {
              await this.client.getCurrentWeather(location);
            }
            break;
          
          case 'forecast':
            if (!location) {
              console.log('Usage: forecast <location>');
            } else {
              await this.client.getForecast(location);
            }
            break;
          
          case 'air':
            if (!location) {
              console.log('Usage: air <location>');
            } else {
              // First geocode, then get air quality
              console.log('📍 Geocoding location...');
              const geoId = await this.client.geocode(location);
              // Air quality response will come via SSE
            }
            break;
          
          case 'tools':
            await this.client.listTools();
            break;
          
          case 'quit':
          case 'exit':
            console.log('👋 Goodbye!');
            this.client.disconnect();
            this.readline.close();
            return;
          
          default:
            if (command) {
              console.log('Unknown command:', command);
            }
        }
      } catch (error) {
        console.error('❌ Error:', error.message);
      }

      // Continue prompting
      setTimeout(() => this.promptUser(), 100);
    });
  }

  stop() {
    this.readline.close();
  }
}

// Example usage
async function main() {
  const client = new WeatherSseClient();
  
  try {
    // Connect to server
    await client.connect();
    
    // Run examples
    console.log('\n🚀 Running examples...\n');
    
    // List tools
    console.log('1. Listing available tools...');
    await client.listTools();
    await sleep(2000);
    
    // Get weather for London
    console.log('\n2. Getting weather for London...');
    await client.getCurrentWeather('London');
    await sleep(2000);
    
    // Get forecast for Tokyo
    console.log('\n3. Getting forecast for Tokyo...');
    await client.getForecast('Tokyo');
    await sleep(2000);
    
    // Geocode and get air quality for New York
    console.log('\n4. Getting air quality for New York...');
    await client.geocode('New York');
    // Note: Air quality will require coordinates from geocoding response
    await sleep(2000);
    
    // Start interactive CLI
    if (process.argv.includes('--interactive')) {
      const cli = new InteractiveCli(client);
      await cli.start();
    } else {
      console.log('\n✅ Examples completed. Use --interactive flag for CLI mode.');
      client.disconnect();
    }
    
  } catch (error) {
    console.error('❌ Failed to run examples:', error.message);
    console.error('Make sure the MCP server is running with SSE transport:');
    console.error('  npm run start:sse');
    process.exit(1);
  }
}

// Batch processing example
async function batchExample() {
  const client = new WeatherSseClient();
  
  try {
    console.log('\n🔄 Batch Processing Example');
    console.log('============================\n');
    
    await client.connect();
    
    const locations = ['London', 'Paris', 'Tokyo', 'New York', 'Sydney'];
    
    console.log(`Getting weather for ${locations.length} cities...`);
    
    // Send all requests
    const requestIds = [];
    for (const location of locations) {
      const id = await client.getCurrentWeather(location);
      requestIds.push(id);
      console.log(`📤 Sent request for ${location} (ID: ${id})`);
      await sleep(500); // Small delay between requests
    }
    
    // Wait for all responses
    console.log('\n⏳ Waiting for responses...');
    await sleep(5000);
    
    client.disconnect();
    console.log('\n✅ Batch processing completed');
    
  } catch (error) {
    console.error('❌ Batch processing failed:', error.message);
  }
}

// Utility function
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down...');
  process.exit(0);
});

// Run based on command line arguments
if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--batch')) {
    batchExample().catch(console.error);
  } else {
    main().catch(console.error);
  }
}

export { WeatherSseClient };