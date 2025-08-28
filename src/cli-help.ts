/**
 * CLI help documentation for MCP Weather Server
 * Provides comprehensive help for all transport options
 */

export function printHelp(): void {
  console.log(`
OpenWeatherMap MCP Server
========================

A Model Context Protocol server that provides weather data through multiple transport options.

USAGE:
  mcp-weather [TRANSPORT] [OPTIONS]

TRANSPORT OPTIONS:
  --stdio                 Use stdio transport (default)
                         Communicates via standard input/output
                         
  --http                  Use HTTP transport
                         Starts an HTTP server for MCP communication
                         
  --sse                   Use Server-Sent Events transport
                         Enables real-time streaming via SSE
                         
  --hybrid                Use hybrid transport (HTTP + SSE)
                         Runs both HTTP and SSE servers simultaneously

CONFIGURATION OPTIONS:
  --port <number>         Port for HTTP or SSE server (default: 3000)
  --http-port <number>    HTTP port for hybrid mode (default: 3000)
  --sse-port <number>     SSE port for hybrid mode (default: 3001)
  --host <address>        Host address to bind to (default: 0.0.0.0)
  --debug                 Enable debug logging
  --help                  Show this help message

EXAMPLES:
  # Default stdio transport (for use with MCP clients)
  mcp-weather
  
  # HTTP transport on port 8080
  mcp-weather --http --port 8080
  
  # SSE transport with debug logging
  mcp-weather --sse --debug
  
  # Hybrid mode with custom ports
  mcp-weather --hybrid --http-port 3000 --sse-port 3001
  
  # HTTP transport on localhost only
  mcp-weather --http --host localhost --port 3000

ENVIRONMENT VARIABLES:
  OPENWEATHER_API_KEY     Your OpenWeatherMap API key (required)
  MCP_TRANSPORT          Default transport type (stdio|http|sse|hybrid)
  MCP_PORT               Default port for HTTP/SSE
  MCP_HOST               Default host address
  MCP_DEBUG              Enable debug mode (true|false)

TRANSPORT DETAILS:

  STDIO Transport:
    - Best for: Direct integration with MCP clients
    - Protocol: JSON-RPC over stdio
    - Use when: Running as a subprocess of an MCP client
    
  HTTP Transport:
    - Best for: Web applications and REST API clients
    - Protocol: JSON-RPC over HTTP POST
    - Endpoint: http://<host>:<port>/mcp
    - Health: http://<host>:<port>/health
    
  SSE Transport:
    - Best for: Real-time streaming applications
    - Protocol: Server-Sent Events
    - Endpoint: http://<host>:<port>/sse
    - Message: POST to http://<host>:<port>/message
    
  Hybrid Transport:
    - Best for: Applications needing both REST and streaming
    - Combines HTTP and SSE on separate ports
    - HTTP endpoint: http://<host>:<http-port>/mcp
    - SSE endpoint: http://<host>:<sse-port>/sse

SECURITY:
  - CORS is enabled by default for HTTP/SSE transports
  - Use --host localhost to restrict to local connections
  - API keys should never be passed as command-line arguments
  - Always use environment variables for sensitive data

For more information, visit: https://github.com/your-org/mcp-weather
`);
}

export function shouldShowHelp(args: string[]): boolean {
  return args.includes('--help') || args.includes('-h') || args.includes('help');
}

export function printVersion(): void {
  console.log('OpenWeatherMap MCP Server v1.0.0');
}

export function shouldShowVersion(args: string[]): boolean {
  return args.includes('--version') || args.includes('-v');
}