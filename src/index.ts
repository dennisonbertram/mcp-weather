#!/usr/bin/env node
/**
 * Main entry point for OpenWeatherMap MCP Server
 * Handles server startup and transport configuration
 */

import { WeatherServer } from './server.js';
import { TransportFactory } from './transports/factory.js';
import { logger } from './logger.js';
import { validateConfig } from './config.js';
import { printHelp, shouldShowHelp, printVersion, shouldShowVersion } from './cli-help.js';

/**
 * Display help information
 */
function showHelp(): void {
  console.log(`
🌦️  OpenWeatherMap MCP Server

DESCRIPTION:
    A comprehensive Model Context Protocol server for accessing OpenWeatherMap 
    weather data. Supports multiple transport protocols and provides current 
    weather, forecasts, air quality data, and geocoding services.

USAGE:
    node dist/index.js [OPTIONS]
    npm start [-- OPTIONS]

TRANSPORT OPTIONS:
    --stdio              Use STDIO transport (default, for MCP clients)
    --http               Use HTTP transport (REST API)
    --sse                Use SSE transport (Server-Sent Events)
    --hybrid             Use Hybrid transport (HTTP + SSE simultaneously)

HTTP/SSE/HYBRID OPTIONS:
    --host <host>        Host to bind to (default: 0.0.0.0)
    --port <port>        Port to listen on (default: 3000 for HTTP, 3001 for SSE)
    --http-port <port>   HTTP port for hybrid mode (default: 3000)
    --sse-port <port>    SSE port for hybrid mode (default: 3001)
    --debug              Enable debug logging

SECURITY OPTIONS:
    --cors-origins <origins>     Comma-separated list of allowed CORS origins
    --enable-security           Enable security headers (helmet.js)
    --session-timeout <ms>      Session timeout in milliseconds (default: 3600000)
    --max-sessions <num>        Maximum number of concurrent sessions (default: 100)

ENVIRONMENT VARIABLES:
    OPENWEATHER_API_KEY         OpenWeatherMap API key (REQUIRED)
    OPENWEATHER_BASE_URL       OpenWeatherMap API base URL
    NODE_ENV                   Environment (development/production)
    LOG_LEVEL                  Logging level (error/warn/info/debug)

EXAMPLES:
    # Start with STDIO transport (for Claude Code, etc.)
    node dist/index.js
    node dist/index.js --stdio

    # Start HTTP server on default port 3000
    node dist/index.js --http
    npm run start:http

    # Start HTTP server on custom port with debug logging
    node dist/index.js --http --port 8080 --debug

    # Start SSE server with CORS restrictions
    node dist/index.js --sse --cors-origins="https://myapp.com,https://localhost:3000"
    
    # Start Hybrid server with custom ports
    node dist/index.js --hybrid --http-port 8080 --sse-port 8081

    # Production HTTP server with security enabled
    NODE_ENV=production node dist/index.js --http --host 0.0.0.0 --enable-security

TRANSPORT COMPARISON:
    STDIO    - For MCP clients (Claude Code, etc.) - Default
    HTTP     - For web applications and REST APIs
    SSE      - For real-time web applications
    HYBRID   - For applications requiring both REST and streaming

API ENDPOINTS (HTTP/SSE only):
    POST /mcp           - JSON-RPC 2.0 requests
    GET  /mcp           - Server-Sent Events (SSE transport only)
    DELETE /mcp         - Terminate session
    GET  /health        - Health check
    GET  /sessions      - Session information (debug)

AVAILABLE TOOLS:
    Weather:
      • get_current_weather(location)
      • get_weather_by_coordinates(lat, lon)
      • get_5day_forecast(location)
      • get_hourly_forecast(location)
      • get_forecast_summary(location)

    Geocoding:
      • geocode_location(location)
      • reverse_geocode(lat, lon)
      • search_cities(query)

    Air Quality:
      • get_air_pollution(lat, lon)
      • get_air_pollution_forecast(lat, lon)
      • get_air_pollution_history(lat, lon, start, end)

    One Call API:
      • get_onecall_weather(lat, lon)
      • get_weather_timemachine(lat, lon, date)
      • get_weather_day_summary(lat, lon, date)

RESOURCES:
    weather://parameters    - Weather parameter reference
    weather://conditions    - Weather condition codes
    weather://languages     - Supported language codes
    weather://status        - API status information

MORE INFORMATION:
    GitHub: https://github.com/your-org/mcp-weather
    Documentation: docs/README.md
    OpenAPI Spec: docs/openapi.yml
`);
}

/**
 * Main function to start the server
 */
async function main(): Promise<void> {
  try {
    // Check for help flag
    if (process.argv.includes('--help') || process.argv.includes('-h')) {
      showHelp();
      return;
    }

    // Check for version flag
    if (process.argv.includes('--version') || process.argv.includes('-v')) {
      try {
        const fs = await import('fs/promises');
        const packageData = await fs.readFile('./package.json', 'utf8');
        const packageJson = JSON.parse(packageData);
        console.log(`OpenWeatherMap MCP Server v${packageJson.version}`);
      } catch (error) {
        console.log('OpenWeatherMap MCP Server v1.0.0');
      }
      return;
    }

    // Validate configuration
    logger.info('Validating configuration...');
    validateConfig();
    
    // Parse transport configuration from command-line args
    const transportConfig = TransportFactory.parseTransportArgs(process.argv);
    logger.info('Transport configuration', transportConfig);
    
    // Create server instance
    logger.info('Initializing OpenWeatherMap MCP Server...');
    const server = new WeatherServer();
    
    // Create transport handler
    const transportHandler = TransportFactory.create(transportConfig);
    
    // Start the server with the transport
    await server.startWithTransport(transportHandler);
    
    logger.info('OpenWeatherMap MCP Server is running', {
      transport: transportConfig.type
    });
    
    // Handle graceful shutdown
    const shutdown = async (signal: string) => {
      logger.info(`Received ${signal}, shutting down gracefully...`);
      await server.stop();
      process.exit(0);
    };
    
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    
  } catch (error: any) {
    logger.error('Failed to start server', { error });
    console.error(JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'error',
      namespace: 'mcp-weather',
      message: 'Server startup failed',
      metadata: {
        error: {
          name: error.name,
          message: error.message,
          stack: error.stack
        }
      }
    }));
    process.exit(1);
  }
}

// Run the main function
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error('Unhandled error:', error);
    process.exit(1);
  });
}

export { main };