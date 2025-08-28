#!/usr/bin/env node

/**
 * Basic MCP Client Example for STDIO Transport
 * Demonstrates how to communicate with the OpenWeatherMap MCP Server via STDIO
 */

import { spawn } from 'child_process';
import { createInterface } from 'readline';

class McpStdioClient {
  constructor(serverPath, apiKey) {
    this.serverPath = serverPath;
    this.apiKey = apiKey;
    this.requestId = 1;
    this.serverProcess = null;
  }

  async start() {
    // Start the MCP server process
    this.serverProcess = spawn('node', [this.serverPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        ...process.env,
        OPENWEATHER_API_KEY: this.apiKey
      }
    });

    // Handle server output
    const readline = createInterface({
      input: this.serverProcess.stdout,
      crlfDelay: Infinity
    });

    readline.on('line', (line) => {
      try {
        const response = JSON.parse(line);
        this.handleResponse(response);
      } catch (error) {
        console.error('Failed to parse response:', line);
      }
    });

    // Handle server errors
    this.serverProcess.stderr.on('data', (data) => {
      console.error('Server error:', data.toString());
    });

    // Wait a moment for the server to initialize
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  sendRequest(method, params = {}) {
    const request = {
      jsonrpc: '2.0',
      id: this.requestId++,
      method,
      params
    };

    console.log('Sending request:', JSON.stringify(request, null, 2));
    this.serverProcess.stdin.write(JSON.stringify(request) + '\n');
  }

  handleResponse(response) {
    console.log('Received response:', JSON.stringify(response, null, 2));
  }

  async stop() {
    if (this.serverProcess) {
      this.serverProcess.kill();
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }
}

// Example usage
async function main() {
  const serverPath = process.argv[2];
  const apiKey = process.argv[3];

  if (!serverPath || !apiKey) {
    console.error('Usage: node mcp-client.js <server-path> <api-key>');
    process.exit(1);
  }

  const client = new McpStdioClient(serverPath, apiKey);

  try {
    await client.start();

    // List available tools
    client.sendRequest('tools/list');

    // Wait for response, then call a tool
    setTimeout(() => {
      client.sendRequest('tools/call', {
        name: 'get_current_weather',
        arguments: {
          location: 'London'
        }
      });
    }, 2000);

    // Get resources
    setTimeout(() => {
      client.sendRequest('resources/list');
    }, 4000);

    // Clean up after 10 seconds
    setTimeout(async () => {
      await client.stop();
      process.exit(0);
    }, 10000);

  } catch (error) {
    console.error('Error:', error);
    await client.stop();
    process.exit(1);
  }
}

// Run if this is the main module
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}