# Task 0002: HTTP Transport Implementation

## Overview
Implement the modern Streamable HTTP transport (protocol version 2025-03-26) for the OpenWeatherMap MCP server, enabling web-based clients to connect via HTTP with session management and SSE notifications.

## Dependencies
- **Prerequisites**: Task 0001 (Transport Abstraction) must be complete
- **Parallel Tasks**: Can work alongside 0003 (SSE), 0004 (Sessions), 0005 (Config)
- **Provides**: HTTP transport for Tasks 0006 (Testing) and 0007 (Documentation)

## Implementation Requirements

### 1. HTTP Transport Handler
Implement the HTTP transport extending BaseTransportHandler.

**File**: `src/transports/http.ts`

**NPM Dependencies to Install**:
```bash
npm install --save express@4.21.2 cors@2.8.5 uuid@11.0.5 compression@1.7.4 helmet@8.0.0
npm install --save-dev @types/express@5.0.0 @types/cors@2.8.17 @types/compression@1.7.5
```

**Implementation**:
```typescript
import { BaseTransportHandler, TransportOptions } from './base.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamable/index.js';
import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';
import { createServer, Server as HttpServer } from 'http';
import { logger } from '../logger.js';
import { v4 as uuidv4 } from 'uuid';

export interface HttpTransportOptions extends TransportOptions {
  port?: number;
  host?: string;
  corsOrigins?: string[];
  enableCompression?: boolean;
  enableSecurity?: boolean;
  sessionTimeout?: number;
  maxSessions?: number;
}

export class HttpTransportHandler extends BaseTransportHandler {
  private app?: Application;
  private httpServer?: HttpServer;
  private sessions: Map<string, StreamableHTTPServerTransport>;
  private mcpServer?: Server;
  private options: HttpTransportOptions;

  constructor(options?: HttpTransportOptions) {
    super('http', options);
    this.sessions = new Map();
    this.options = {
      port: 3000,
      host: '0.0.0.0',
      corsOrigins: ['*'],
      enableCompression: true,
      enableSecurity: true,
      sessionTimeout: 3600000, // 1 hour
      maxSessions: 100,
      ...options
    };
  }

  async createTransport(): Promise<StreamableHTTPServerTransport> {
    return new StreamableHTTPServerTransport({
      sessionIdGenerator: () => uuidv4(),
      enableDnsRebindingProtection: this.options.enableSecurity,
      allowedHosts: this.options.host === '0.0.0.0' 
        ? ['127.0.0.1', 'localhost'] 
        : [this.options.host!],
    });
  }

  async start(server: Server): Promise<void> {
    this.info.status = 'starting';
    logger.info('Starting HTTP transport', this.options);
    
    try {
      this.mcpServer = server;
      this.app = this.createExpressApp();
      this.setupRoutes();
      
      await this.startHttpServer();
      
      this.info.status = 'running';
      this.info.startedAt = new Date();
      this.info.config = {
        port: this.options.port,
        host: this.options.host,
        sessions: 0
      };
      
      logger.info('HTTP transport started successfully', {
        port: this.options.port,
        host: this.options.host
      });
    } catch (error) {
      this.info.status = 'stopped';
      logger.error('Failed to start HTTP transport', { error });
      throw error;
    }
  }

  private createExpressApp(): Application {
    const app = express();
    
    // Security middleware
    if (this.options.enableSecurity) {
      app.use(helmet({
        contentSecurityPolicy: false, // Allow SSE
        crossOriginEmbedderPolicy: false
      }));
    }
    
    // Compression
    if (this.options.enableCompression) {
      app.use(compression());
    }
    
    // CORS
    app.use(cors({
      origin: this.options.corsOrigins,
      credentials: true,
      exposedHeaders: ['mcp-session-id'],
      allowedHeaders: ['Content-Type', 'mcp-session-id', 'Authorization']
    }));
    
    // JSON parsing
    app.use(express.json({ limit: '10mb' }));
    
    // Request logging
    app.use((req, res, next) => {
      logger.debug('HTTP request', {
        method: req.method,
        path: req.path,
        sessionId: req.headers['mcp-session-id']
      });
      next();
    });
    
    return app;
  }

  private setupRoutes(): void {
    if (!this.app) throw new Error('Express app not initialized');
    
    // Health check endpoint
    this.app.get('/health', this.handleHealthCheck.bind(this));
    
    // MCP endpoints
    this.app.post('/mcp', this.handleMcpRequest.bind(this));
    this.app.get('/mcp', this.handleSseConnection.bind(this));
    this.app.delete('/mcp', this.handleSessionTermination.bind(this));
    
    // Session info endpoint
    this.app.get('/sessions', this.handleSessionInfo.bind(this));
    
    // 404 handler
    this.app.use(this.handle404.bind(this));
    
    // Error handler
    this.app.use(this.handleError.bind(this));
  }

  private async handleMcpRequest(req: Request, res: Response): Promise<void> {
    try {
      const sessionId = req.headers['mcp-session-id'] as string;
      let transport: StreamableHTTPServerTransport;
      
      // Check if this is an initialization request
      const isInit = req.body?.method === 'initialize';
      
      if (sessionId && this.sessions.has(sessionId)) {
        // Existing session
        transport = this.sessions.get(sessionId)!;
        logger.debug('Using existing session', { sessionId });
      } else if (isInit) {
        // Create new session
        if (this.sessions.size >= this.options.maxSessions!) {
          res.status(503).json({
            jsonrpc: '2.0',
            error: {
              code: -32000,
              message: 'Maximum sessions reached'
            },
            id: req.body.id || null
          });
          return;
        }
        
        transport = await this.createTransport();
        const newSessionId = transport.sessionId!;
        this.sessions.set(newSessionId, transport);
        
        // Connect to MCP server
        await this.mcpServer!.connect(transport);
        
        logger.info('Created new HTTP session', { sessionId: newSessionId });
        
        // Set session ID header for response
        res.setHeader('mcp-session-id', newSessionId);
      } else {
        // No session and not initializing
        res.status(400).json({
          jsonrpc: '2.0',
          error: {
            code: -32000,
            message: 'No session. Send initialize request first.'
          },
          id: req.body?.id || null
        });
        return;
      }
      
      // Handle the request through the transport
      await transport.handleRequest(req, res, req.body);
      
      // Update session activity
      this.updateSessionActivity(transport.sessionId!);
      
    } catch (error: any) {
      logger.error('Error handling MCP request', { error });
      res.status(500).json({
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: 'Internal server error',
          data: error.message
        },
        id: req.body?.id || null
      });
    }
  }

  private async handleSseConnection(req: Request, res: Response): Promise<void> {
    try {
      const sessionId = req.headers['mcp-session-id'] as string;
      
      if (!sessionId || !this.sessions.has(sessionId)) {
        res.status(400).send('Invalid or missing session ID');
        return;
      }
      
      const transport = this.sessions.get(sessionId)!;
      
      // Set SSE headers
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no' // Disable proxy buffering
      });
      
      // Handle SSE through transport
      await transport.handleSse(req, res);
      
      logger.debug('SSE connection established', { sessionId });
      
      // Clean up on disconnect
      req.on('close', () => {
        logger.debug('SSE connection closed', { sessionId });
      });
      
    } catch (error: any) {
      logger.error('Error handling SSE connection', { error });
      res.status(500).send('Internal server error');
    }
  }

  private async handleSessionTermination(req: Request, res: Response): Promise<void> {
    try {
      const sessionId = req.headers['mcp-session-id'] as string;
      
      if (!sessionId || !this.sessions.has(sessionId)) {
        res.status(404).json({
          jsonrpc: '2.0',
          error: {
            code: -32000,
            message: 'Session not found'
          },
          id: null
        });
        return;
      }
      
      // Close transport
      const transport = this.sessions.get(sessionId)!;
      await transport.close();
      
      // Remove from sessions
      this.sessions.delete(sessionId);
      
      logger.info('Session terminated', { sessionId });
      
      res.status(200).json({
        jsonrpc: '2.0',
        result: { terminated: true },
        id: null
      });
      
    } catch (error: any) {
      logger.error('Error terminating session', { error });
      res.status(500).json({
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: 'Internal server error'
        },
        id: null
      });
    }
  }

  private handleHealthCheck(req: Request, res: Response): void {
    res.json({
      status: 'healthy',
      transport: 'http',
      sessions: this.sessions.size,
      uptime: Date.now() - this.info.startedAt!.getTime(),
      config: {
        port: this.options.port,
        host: this.options.host,
        maxSessions: this.options.maxSessions
      }
    });
  }

  private handleSessionInfo(req: Request, res: Response): void {
    const sessionList = Array.from(this.sessions.keys()).map(id => ({
      id,
      active: true
    }));
    
    res.json({
      count: this.sessions.size,
      max: this.options.maxSessions,
      sessions: sessionList
    });
  }

  private handle404(req: Request, res: Response): void {
    res.status(404).json({
      error: 'Not found',
      message: `Cannot ${req.method} ${req.path}`,
      availableEndpoints: [
        'POST /mcp - MCP JSON-RPC requests',
        'GET /mcp - SSE notifications',
        'DELETE /mcp - Terminate session',
        'GET /health - Health check',
        'GET /sessions - Session information'
      ]
    });
  }

  private handleError(err: any, req: Request, res: Response, next: any): void {
    logger.error('Express error handler', { error: err });
    res.status(500).json({
      error: 'Internal server error',
      message: err.message
    });
  }

  private async startHttpServer(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.httpServer = createServer(this.app!);
      
      this.httpServer.listen(this.options.port, this.options.host!, () => {
        resolve();
      });
      
      this.httpServer.on('error', reject);
    });
  }

  private updateSessionActivity(sessionId: string): void {
    // Could implement session timeout logic here
    // For now, just log activity
    logger.debug('Session activity', { sessionId });
  }

  async stop(): Promise<void> {
    this.info.status = 'stopping';
    logger.info('Stopping HTTP transport');
    
    try {
      // Close all sessions
      for (const [sessionId, transport] of this.sessions) {
        await transport.close();
        logger.debug('Closed session', { sessionId });
      }
      this.sessions.clear();
      
      // Stop HTTP server
      if (this.httpServer) {
        await new Promise<void>((resolve) => {
          this.httpServer!.close(() => resolve());
        });
      }
      
      this.info.status = 'stopped';
      logger.info('HTTP transport stopped');
    } catch (error) {
      logger.error('Error stopping HTTP transport', { error });
      throw error;
    }
  }
}
```

### 2. Update Transport Factory
Add HTTP transport to factory.

**File Modifications**: `src/transports/factory.ts`

```typescript
import { HttpTransportHandler } from './http.js';

// Update the create method
case 'http':
  return new HttpTransportHandler(config.options);
```

## Testing Strategy

### Phase 1: Unit Tests
**File**: `tests/transports/http.test.ts`

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { HttpTransportHandler } from '../../src/transports/http';
import { WeatherServer } from '../../src/server';
import axios from 'axios';

describe('HttpTransportHandler', () => {
  let handler: HttpTransportHandler;
  let server: WeatherServer;
  const port = 3456; // Use non-standard port for tests
  
  beforeAll(async () => {
    handler = new HttpTransportHandler({ port });
    server = new WeatherServer();
    await server.startWithTransport(handler);
  });
  
  afterAll(async () => {
    await server.stop();
  });
  
  it('should start HTTP server on specified port', async () => {
    const response = await axios.get(`http://localhost:${port}/health`);
    expect(response.status).toBe(200);
    expect(response.data.transport).toBe('http');
  });
  
  it('should handle MCP initialize request', async () => {
    const response = await axios.post(`http://localhost:${port}/mcp`, {
      jsonrpc: '2.0',
      method: 'initialize',
      params: { capabilities: {} },
      id: 1
    });
    
    expect(response.status).toBe(200);
    expect(response.headers['mcp-session-id']).toBeDefined();
    expect(response.data.result).toBeDefined();
  });
});
```

### Phase 2: Integration Tests
Test with actual curl commands.

```bash
# Start server with HTTP transport
node dist/index.js --http --port 3000 &
SERVER_PID=$!

# Wait for server to start
sleep 2

# Test health endpoint
curl -X GET http://localhost:3000/health | jq .

# Initialize MCP session
SESSION_ID=$(curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"initialize","params":{"capabilities":{}},"id":1}' \
  -s -D - | grep -i mcp-session-id | cut -d' ' -f2 | tr -d '\r')

echo "Session ID: $SESSION_ID"

# List tools using session
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "mcp-session-id: $SESSION_ID" \
  -d '{"jsonrpc":"2.0","method":"tools/list","id":2}' | jq .

# Call weather tool
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -H "mcp-session-id: $SESSION_ID" \
  -d '{
    "jsonrpc":"2.0",
    "method":"tools/call",
    "params":{
      "name":"get_current_weather",
      "arguments":{"location":"London"}
    },
    "id":3
  }' | jq .

# Test SSE connection
curl -N -H "mcp-session-id: $SESSION_ID" \
  -H "Accept: text/event-stream" \
  http://localhost:3000/mcp &
SSE_PID=$!

# Terminate session
curl -X DELETE http://localhost:3000/mcp \
  -H "mcp-session-id: $SESSION_ID" | jq .

# Clean up
kill $SSE_PID $SERVER_PID
```

### Phase 3: Load Testing
Test concurrent sessions.

```bash
# Create script for concurrent session testing
cat > test-concurrent.sh << 'EOF'
#!/bin/bash
create_session() {
  local id=$1
  local session=$(curl -s -X POST http://localhost:3000/mcp \
    -H "Content-Type: application/json" \
    -d '{"jsonrpc":"2.0","method":"initialize","params":{},"id":1}' \
    -D - | grep -i mcp-session-id | cut -d' ' -f2 | tr -d '\r')
  
  echo "Session $id: $session"
  
  # Make some requests
  for i in {1..5}; do
    curl -s -X POST http://localhost:3000/mcp \
      -H "Content-Type: application/json" \
      -H "mcp-session-id: $session" \
      -d '{"jsonrpc":"2.0","method":"tools/list","id":'$i'}' > /dev/null
  done
}

# Create 10 concurrent sessions
for i in {1..10}; do
  create_session $i &
done

wait
echo "All sessions completed"

# Check session count
curl -s http://localhost:3000/sessions | jq .
EOF

chmod +x test-concurrent.sh
./test-concurrent.sh
```

## Success Criteria
- [ ] HTTP server starts on configurable port
- [ ] Health check endpoint returns server status
- [ ] MCP initialize creates new session with ID
- [ ] Session ID required for non-initialize requests
- [ ] All 15 weather tools accessible via HTTP
- [ ] SSE endpoint provides real-time notifications
- [ ] Session termination cleans up resources
- [ ] Concurrent sessions handled correctly
- [ ] CORS configured for web clients
- [ ] Compression and security headers applied
- [ ] Graceful shutdown closes all sessions
- [ ] Error responses follow JSON-RPC format

## Error Handling
- Port already in use: Clear error with alternative port suggestion
- Maximum sessions reached: 503 status with retry guidance
- Invalid session ID: 400 status with initialization instructions
- Malformed JSON-RPC: Proper error response per spec
- Network errors: Logged with session context
- Transport errors: Graceful degradation with error details

## Performance Targets
- Session creation: < 50ms
- Request routing: < 10ms overhead
- SSE latency: < 100ms for notifications
- Memory per session: < 1MB
- Concurrent sessions: 100+ supported
- Request throughput: 1000+ req/sec

## Security Implementation
- CORS with configurable origins
- DNS rebinding protection
- Helmet security headers
- Request size limits (10MB default)
- Session timeout (1 hour default)
- Rate limiting ready (for future implementation)
- No sensitive data in logs

## Configuration
Environment variables and defaults:
```bash
MCP_HTTP_PORT=3000
MCP_HTTP_HOST=0.0.0.0
MCP_CORS_ORIGINS=http://localhost:*,https://example.com
MCP_SESSION_TIMEOUT=3600000
MCP_MAX_SESSIONS=100
MCP_ENABLE_COMPRESSION=true
MCP_ENABLE_SECURITY=true
```

## Documentation Requirements
- API endpoint documentation with examples
- Session management guide
- CORS configuration instructions
- Security best practices
- Performance tuning guide

## Completion Checklist
- [ ] HttpTransportHandler implemented
- [ ] Express app configured with middleware
- [ ] All MCP endpoints functional
- [ ] Session management working
- [ ] Health and info endpoints added
- [ ] Factory updated to create HTTP transport
- [ ] Unit tests passing
- [ ] Integration tests successful
- [ ] Load testing completed
- [ ] Security headers verified
- [ ] Documentation written
- [ ] Error handling comprehensive

## Notes for Parallel Development
- Task 0003 (SSE) can reference this for SSE endpoint patterns
- Task 0004 (Sessions) can extend session management here
- Task 0005 (Config) can add HTTP-specific configuration
- Task 0006 (Testing) should include HTTP transport tests
- Task 0007 (Docs) needs HTTP client examples