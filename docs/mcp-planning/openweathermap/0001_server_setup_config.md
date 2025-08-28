# Server Setup & Configuration

## Overview
This task establishes the foundational MCP server structure with proper configuration management, error handling, and transport support for the OpenWeatherMap API integration.

## Implementation Requirements

### Core Server Setup
Create the main server file (`src/index.js`) with:
- MCP SDK initialization
- Transport layer configuration (stdio and HTTP/SSE)
- Environment variable loading
- Rate limiting setup
- Structured logging

### Configuration Management
Implement configuration module (`src/config.js`):
```javascript
{
  apiKey: process.env.OPENWEATHER_API_KEY,
  baseUrl: process.env.OPENWEATHER_BASE_URL || 'https://api.openweathermap.org/data/2.5',
  geoUrl: process.env.OPENWEATHER_GEO_URL || 'https://api.openweathermap.org/geo/1.0',
  oneCallUrl: process.env.OPENWEATHER_ONECALL_URL || 'https://api.openweathermap.org/data/3.0',
  rateLimits: {
    calls: parseInt(process.env.RATE_LIMIT_CALLS) || 60,
    window: parseInt(process.env.RATE_LIMIT_WINDOW) || 60000
  },
  debug: process.env.DEBUG === 'true'
}
```

### HTTP Client Setup
Create API client module (`src/api-client.js`):
- Axios instance with base configuration
- Request interceptors for API key injection
- Response interceptors for error handling
- Rate limiting with p-queue
- Automatic retry logic for transient failures

### Error Handling
Implement error handler module (`src/errors.js`):
```javascript
class OpenWeatherError extends Error {
  constructor(message, code, details) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

// Error codes mapping
const ERROR_CODES = {
  401: 'Invalid API key',
  404: 'Location not found',
  429: 'Rate limit exceeded',
  500: 'OpenWeatherMap API error'
};
```

### Package.json Configuration
```json
{
  "name": "@mcp/openweathermap-server",
  "version": "1.0.0",
  "description": "MCP server for OpenWeatherMap API integration",
  "main": "src/index.js",
  "type": "module",
  "bin": {
    "mcp-openweathermap": "./src/index.js"
  },
  "scripts": {
    "start": "node src/index.js",
    "dev": "DEBUG=true node src/index.js",
    "test": "vitest",
    "test:api": "bash scripts/test-api.sh",
    "test:mcp": "bash scripts/test-mcp.sh",
    "test:transport": "bash scripts/test-transport.sh"
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "0.6.2",
    "axios": "1.7.9",
    "dotenv": "16.4.7",
    "p-queue": "8.0.1",
    "zod": "3.24.1"
  },
  "devDependencies": {
    "vitest": "2.1.8"
  }
}
```

## Testing Strategy

### Phase 1: API Connection Testing
```bash
# Test API key validity
curl "https://api.openweathermap.org/data/2.5/weather?q=London&appid=$OPENWEATHER_API_KEY" \
  > fixtures/api_connection_test.json

# Test error responses
curl "https://api.openweathermap.org/data/2.5/weather?q=InvalidCity12345&appid=$OPENWEATHER_API_KEY" \
  > fixtures/api_error_404.json

curl "https://api.openweathermap.org/data/2.5/weather?q=London&appid=invalid_key" \
  > fixtures/api_error_401.json
```

### Phase 2: MCP Server Testing
```bash
# Test server initialization
echo '{"jsonrpc":"2.0","method":"initialize","params":{"protocolVersion":"1.0.0","capabilities":{}},"id":1}' | node src/index.js

# Test tool listing
echo '{"jsonrpc":"2.0","method":"tools/list","id":2}' | node src/index.js

# Test resource listing  
echo '{"jsonrpc":"2.0","method":"resources/list","id":3}' | node src/index.js
```

### Phase 3: Transport Testing
```bash
# Start HTTP server
node src/index.js --transport http --port 3000 &

# Test HTTP transport
curl -X POST http://localhost:3000/mcp/message \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"tools/list","id":1}'

# Test SSE transport
curl -N -H "Accept: text/event-stream" http://localhost:3000/mcp/sse
```

### Automated Tests (Vitest)
```javascript
// tests/server.test.js
describe('Server Configuration', () => {
  it('should load environment variables correctly', () => {
    // Test config loading
  });
  
  it('should handle missing API key gracefully', () => {
    // Test error handling
  });
  
  it('should initialize MCP server properly', () => {
    // Test server initialization
  });
});
```

## Success Criteria
- [ ] Server starts successfully with proper configuration
- [ ] Environment variables are loaded and validated
- [ ] API client connects to OpenWeatherMap successfully
- [ ] Rate limiting prevents exceeding API limits
- [ ] Error handling provides informative messages
- [ ] Both stdio and HTTP transports work correctly
- [ ] Structured logging provides debug information
- [ ] All three testing phases pass

## Dependencies
This is the foundational task - no dependencies on other tasks.