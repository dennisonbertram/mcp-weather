# Task 0003: SSE Transport Implementation

## Overview
Implement legacy Server-Sent Events (SSE) transport for backward compatibility with older MCP clients that use the 2024-11-05 protocol version. This provides a simpler alternative to the modern Streamable HTTP transport.

## Dependencies
- **Prerequisites**: Task 0001 (Transport Abstraction) must be complete
- **Parallel Tasks**: Can work alongside 0002 (HTTP), 0004 (Sessions), 0005 (Config)
- **Provides**: SSE transport for Tasks 0006 (Testing) and 0007 (Documentation)

## Implementation Requirements

### 1. SSE Transport Handler
Implement SSE transport with legacy protocol support.

**File**: `src/transports/sse.ts`

**Implementation**:
```typescript
import { BaseTransportHandler, TransportOptions } from './base.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import { createServer, Server as HttpServer } from 'http';
import { logger } from '../logger.js';
import { v4 as uuidv4 } from 'uuid';

export interface SseTransportOptions extends TransportOptions {
  port?: number;
  host?: string;
  corsOrigins?: string[];
  endpoint?: string;
  messageEndpoint?: string;
  keepAliveInterval?: number;
  maxConnections?: number;
}

interface SseConnection {
  id: string;
  transport: SSEServerTransport;
  response: Response;
  created: Date;
  lastActivity: Date;
}

export class SseTransportHandler extends BaseTransportHandler {
  private app?: Application;
  private httpServer?: HttpServer;
  private connections: Map<string, SseConnection>;
  private mcpServer?: Server;
  private options: SseTransportOptions;
  private keepAliveTimer?: NodeJS.Timeout;

  constructor(options?: SseTransportOptions) {
    super('sse', options);
    this.connections = new Map();
    this.options = {
      port: 3001, // Different default port from HTTP
      host: '0.0.0.0',
      corsOrigins: ['*'],
      endpoint: '/sse',
      messageEndpoint: '/message',
      keepAliveInterval: 30000, // 30 seconds
      maxConnections: 50,
      ...options
    };
  }

  async createTransport(): Promise<SSEServerTransport> {
    // SSE transport is created per connection with response object
    throw new Error('SSE transport requires response object - use createSseTransport');
  }

  private createSseTransport(res: Response): SSEServerTransport {
    // Create SSE transport with the response object
    return new SSEServerTransport(this.options.messageEndpoint!, res);
  }

  async start(server: Server): Promise<void> {
    this.info.status = 'starting';
    logger.info('Starting SSE transport', this.options);
    
    try {
      this.mcpServer = server;
      this.app = this.createExpressApp();
      this.setupRoutes();
      
      await this.startHttpServer();
      this.startKeepAlive();
      
      this.info.status = 'running';
      this.info.startedAt = new Date();
      this.info.config = {
        port: this.options.port,
        host: this.options.host,
        endpoint: this.options.endpoint,
        connections: 0
      };
      
      logger.info('SSE transport started successfully', {
        port: this.options.port,
        host: this.options.host,
        endpoint: this.options.endpoint
      });
    } catch (error) {
      this.info.status = 'stopped';
      logger.error('Failed to start SSE transport', { error });
      throw error;
    }
  }

  private createExpressApp(): Application {
    const app = express();
    
    // CORS for SSE
    app.use(cors({
      origin: this.options.corsOrigins,
      credentials: true,
      exposedHeaders: ['X-Connection-Id'],
      allowedHeaders: ['Content-Type', 'X-Connection-Id', 'Last-Event-ID']
    }));
    
    // JSON parsing for message endpoint
    app.use(express.json({ limit: '10mb' }));
    
    // Request logging
    app.use((req, res, next) => {
      logger.debug('SSE transport request', {
        method: req.method,
        path: req.path,
        connectionId: req.headers['x-connection-id']
      });
      next();
    });
    
    return app;
  }

  private setupRoutes(): void {
    if (!this.app) throw new Error('Express app not initialized');
    
    // Health check
    this.app.get('/health', this.handleHealthCheck.bind(this));
    
    // SSE connection endpoint
    this.app.get(this.options.endpoint!, this.handleSseConnection.bind(this));
    
    // Message posting endpoint (legacy protocol)
    this.app.post(this.options.messageEndpoint!, this.handleMessage.bind(this));
    
    // Connection info
    this.app.get('/connections', this.handleConnectionInfo.bind(this));
    
    // Disconnect endpoint
    this.app.post('/disconnect', this.handleDisconnect.bind(this));
    
    // 404 handler
    this.app.use(this.handle404.bind(this));
    
    // Error handler
    this.app.use(this.handleError.bind(this));
  }

  private async handleSseConnection(req: Request, res: Response): Promise<void> {
    try {
      // Check connection limit
      if (this.connections.size >= this.options.maxConnections!) {
        res.status(503).send('Maximum connections reached');
        return;
      }
      
      // Set up SSE headers
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no', // Disable Nginx buffering
        'Access-Control-Allow-Origin': '*'
      });
      
      // Create connection ID
      const connectionId = uuidv4();
      res.write(`data: {"type":"connection","id":"${connectionId}"}\n\n`);
      
      // Set connection ID header for client reference
      res.setHeader('X-Connection-Id', connectionId);
      
      // Create SSE transport
      const transport = this.createSseTransport(res);
      
      // Create connection object
      const connection: SseConnection = {
        id: connectionId,
        transport,
        response: res,
        created: new Date(),
        lastActivity: new Date()
      };
      
      this.connections.set(connectionId, connection);
      
      // Connect to MCP server
      await this.mcpServer!.connect(transport);
      
      logger.info('SSE connection established', { 
        connectionId,
        totalConnections: this.connections.size
      });
      
      // Send initial ping
      this.sendPing(connection);
      
      // Handle client disconnect
      req.on('close', () => {
        this.handleClientDisconnect(connectionId);
      });
      
      // Handle errors
      req.on('error', (error) => {
        logger.error('SSE connection error', { connectionId, error });
        this.handleClientDisconnect(connectionId);
      });
      
    } catch (error: any) {
      logger.error('Error establishing SSE connection', { error });
      res.status(500).send('Failed to establish SSE connection');
    }
  }

  private async handleMessage(req: Request, res: Response): Promise<void> {
    try {
      const connectionId = req.headers['x-connection-id'] as string;
      
      if (!connectionId || !this.connections.has(connectionId)) {
        res.status(400).json({
          jsonrpc: '2.0',
          error: {
            code: -32000,
            message: 'Invalid or missing connection ID'
          },
          id: req.body?.id || null
        });
        return;
      }
      
      const connection = this.connections.get(connectionId)!;
      connection.lastActivity = new Date();
      
      // Process message through transport
      const result = await connection.transport.handleMessage(req.body);
      
      // Send response
      res.json(result);
      
      logger.debug('Message processed', { 
        connectionId,
        method: req.body?.method
      });
      
    } catch (error: any) {
      logger.error('Error handling message', { error });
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

  private handleHealthCheck(req: Request, res: Response): void {
    res.json({
      status: 'healthy',
      transport: 'sse',
      connections: this.connections.size,
      uptime: Date.now() - this.info.startedAt!.getTime(),
      config: {
        port: this.options.port,
        host: this.options.host,
        endpoint: this.options.endpoint,
        maxConnections: this.options.maxConnections
      }
    });
  }

  private handleConnectionInfo(req: Request, res: Response): void {
    const connectionList = Array.from(this.connections.entries()).map(([id, conn]) => ({
      id,
      created: conn.created,
      lastActivity: conn.lastActivity,
      duration: Date.now() - conn.created.getTime()
    }));
    
    res.json({
      count: this.connections.size,
      max: this.options.maxConnections,
      connections: connectionList
    });
  }

  private async handleDisconnect(req: Request, res: Response): Promise<void> {
    const connectionId = req.body?.connectionId || req.headers['x-connection-id'];
    
    if (!connectionId || !this.connections.has(connectionId)) {
      res.status(404).json({
        error: 'Connection not found'
      });
      return;
    }
    
    await this.closeConnection(connectionId);
    
    res.json({
      disconnected: true,
      connectionId
    });
  }

  private handle404(req: Request, res: Response): void {
    res.status(404).json({
      error: 'Not found',
      message: `Cannot ${req.method} ${req.path}`,
      availableEndpoints: [
        `GET ${this.options.endpoint} - SSE connection`,
        `POST ${this.options.messageEndpoint} - Send messages`,
        'POST /disconnect - Close connection',
        'GET /health - Health check',
        'GET /connections - Connection information'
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

  private handleClientDisconnect(connectionId: string): void {
    logger.info('Client disconnected', { connectionId });
    this.closeConnection(connectionId).catch(error => {
      logger.error('Error closing connection', { connectionId, error });
    });
  }

  private async closeConnection(connectionId: string): Promise<void> {
    const connection = this.connections.get(connectionId);
    if (!connection) return;
    
    try {
      // Close transport
      await connection.transport.close();
      
      // End response if still open
      if (!connection.response.headersSent) {
        connection.response.end();
      }
      
      // Remove from connections
      this.connections.delete(connectionId);
      
      logger.info('Connection closed', { 
        connectionId,
        remainingConnections: this.connections.size
      });
    } catch (error) {
      logger.error('Error closing connection', { connectionId, error });
    }
  }

  private startKeepAlive(): void {
    this.keepAliveTimer = setInterval(() => {
      for (const connection of this.connections.values()) {
        this.sendPing(connection);
      }
    }, this.options.keepAliveInterval!);
  }

  private sendPing(connection: SseConnection): void {
    try {
      // Send SSE comment as keep-alive
      connection.response.write(':ping\n\n');
      logger.debug('Keep-alive ping sent', { connectionId: connection.id });
    } catch (error) {
      logger.error('Error sending ping', { 
        connectionId: connection.id,
        error
      });
      // Connection likely closed, clean up
      this.handleClientDisconnect(connection.id);
    }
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

  async stop(): Promise<void> {
    this.info.status = 'stopping';
    logger.info('Stopping SSE transport');
    
    try {
      // Stop keep-alive timer
      if (this.keepAliveTimer) {
        clearInterval(this.keepAliveTimer);
      }
      
      // Close all connections
      for (const connectionId of this.connections.keys()) {
        await this.closeConnection(connectionId);
      }
      
      // Stop HTTP server
      if (this.httpServer) {
        await new Promise<void>((resolve) => {
          this.httpServer!.close(() => resolve());
        });
      }
      
      this.info.status = 'stopped';
      logger.info('SSE transport stopped');
    } catch (error) {
      logger.error('Error stopping SSE transport', { error });
      throw error;
    }
  }
}
```

### 2. Update Transport Factory
Add SSE transport to factory.

**File Modifications**: `src/transports/factory.ts`

```typescript
import { SseTransportHandler } from './sse.js';

// Update the create method
case 'sse':
  return new SseTransportHandler(config.options);
```

## Testing Strategy

### Phase 1: Unit Tests
**File**: `tests/transports/sse.test.ts`

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { SseTransportHandler } from '../../src/transports/sse';
import { WeatherServer } from '../../src/server';
import axios from 'axios';
import EventSource from 'eventsource';

describe('SseTransportHandler', () => {
  let handler: SseTransportHandler;
  let server: WeatherServer;
  const port = 3457;
  
  beforeAll(async () => {
    handler = new SseTransportHandler({ port });
    server = new WeatherServer();
    await server.startWithTransport(handler);
  });
  
  afterAll(async () => {
    await server.stop();
  });
  
  it('should establish SSE connection', (done) => {
    const eventSource = new EventSource(`http://localhost:${port}/sse`);
    
    eventSource.onopen = () => {
      expect(eventSource.readyState).toBe(EventSource.OPEN);
      eventSource.close();
      done();
    };
    
    eventSource.onerror = (error) => {
      eventSource.close();
      done(error);
    };
  });
  
  it('should handle message through POST endpoint', async () => {
    // First establish SSE connection
    const connectionId = await new Promise<string>((resolve) => {
      const es = new EventSource(`http://localhost:${port}/sse`);
      es.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.type === 'connection') {
          resolve(data.id);
          es.close();
        }
      };
    });
    
    // Send message
    const response = await axios.post(`http://localhost:${port}/message`, {
      jsonrpc: '2.0',
      method: 'initialize',
      params: { capabilities: {} },
      id: 1
    }, {
      headers: {
        'X-Connection-Id': connectionId
      }
    });
    
    expect(response.status).toBe(200);
    expect(response.data.result).toBeDefined();
  });
});
```

### Phase 2: Integration Tests
Test SSE with curl and event streaming.

```bash
# Start server with SSE transport
node dist/index.js --sse --port 3001 &
SERVER_PID=$!
sleep 2

# Establish SSE connection and capture connection ID
exec 3< <(curl -N -s -H "Accept: text/event-stream" http://localhost:3001/sse)

# Read initial connection message
read -r line <&3
echo "Initial message: $line"

# Extract connection ID (parse the JSON)
CONNECTION_ID=$(echo "$line" | sed 's/data: //' | jq -r '.id')
echo "Connection ID: $CONNECTION_ID"

# Send initialize message
curl -X POST http://localhost:3001/message \
  -H "Content-Type: application/json" \
  -H "X-Connection-Id: $CONNECTION_ID" \
  -d '{"jsonrpc":"2.0","method":"initialize","params":{"capabilities":{}},"id":1}' | jq .

# List tools
curl -X POST http://localhost:3001/message \
  -H "Content-Type: application/json" \
  -H "X-Connection-Id: $CONNECTION_ID" \
  -d '{"jsonrpc":"2.0","method":"tools/list","id":2}' | jq .

# Call weather tool
curl -X POST http://localhost:3001/message \
  -H "Content-Type: application/json" \
  -H "X-Connection-Id: $CONNECTION_ID" \
  -d '{
    "jsonrpc":"2.0",
    "method":"tools/call",
    "params":{
      "name":"get_current_weather",
      "arguments":{"location":"Paris"}
    },
    "id":3
  }' | jq .

# Check connections
curl http://localhost:3001/connections | jq .

# Disconnect
curl -X POST http://localhost:3001/disconnect \
  -H "Content-Type: application/json" \
  -d "{\"connectionId\":\"$CONNECTION_ID\"}" | jq .

# Clean up
exec 3<&-
kill $SERVER_PID
```

### Phase 3: Keep-Alive Testing
Test connection persistence and timeouts.

```bash
# Create test script for keep-alive
cat > test-keepalive.sh << 'EOF'
#!/bin/bash

# Connect and monitor keep-alive
(curl -N -s -H "Accept: text/event-stream" http://localhost:3001/sse | while read line; do
  if [[ "$line" == ":ping" ]]; then
    echo "$(date): Keep-alive received"
  else
    echo "$(date): $line"
  fi
done) &

CURL_PID=$!

# Let it run for 2 minutes to see multiple keep-alives
sleep 120

# Check connection is still active
curl http://localhost:3001/connections | jq .

kill $CURL_PID
EOF

chmod +x test-keepalive.sh
./test-keepalive.sh
```

## Success Criteria
- [ ] SSE connection established with event stream
- [ ] Connection ID generated and returned
- [ ] Messages processed through POST endpoint
- [ ] All 15 weather tools accessible via SSE
- [ ] Keep-alive pings maintain connection
- [ ] Multiple concurrent connections supported
- [ ] Graceful disconnect handling
- [ ] Connection info endpoint working
- [ ] CORS configured for browser clients
- [ ] Error handling for dropped connections
- [ ] Connection limits enforced
- [ ] Clean shutdown of all connections

## Error Handling
- Maximum connections: 503 status with clear message
- Invalid connection ID: 400 status with guidance
- Dropped connections: Automatic cleanup
- Message errors: JSON-RPC error format
- Network failures: Logged and connections cleaned
- Keep-alive failures: Connection removed

## Performance Targets
- Connection establishment: < 100ms
- Message round-trip: < 50ms overhead
- Keep-alive interval: 30 seconds default
- Memory per connection: < 500KB
- Concurrent connections: 50+ supported
- Event delivery: < 10ms latency

## Security Considerations
- Connection ID validation
- CORS headers for browser security
- Request size limits
- Connection count limits
- No sensitive data in event stream
- Automatic connection timeout

## Configuration
Environment variables and defaults:
```bash
MCP_SSE_PORT=3001
MCP_SSE_HOST=0.0.0.0
MCP_SSE_ENDPOINT=/sse
MCP_SSE_MESSAGE_ENDPOINT=/message
MCP_SSE_KEEPALIVE=30000
MCP_SSE_MAX_CONNECTIONS=50
MCP_SSE_CORS_ORIGINS=*
```

## Documentation Requirements
- SSE protocol explanation
- Connection lifecycle documentation
- Browser EventSource examples
- Keep-alive behavior
- Error recovery patterns

## Completion Checklist
- [ ] SseTransportHandler implemented
- [ ] Express app with SSE routes
- [ ] Connection management working
- [ ] Message endpoint functional
- [ ] Keep-alive mechanism active
- [ ] Factory updated for SSE
- [ ] Unit tests passing
- [ ] Integration tests successful
- [ ] Keep-alive tested
- [ ] Multiple connections verified
- [ ] Documentation written
- [ ] Error scenarios tested

## Notes for Parallel Development
- Task 0002 (HTTP) uses similar Express setup
- Task 0004 (Sessions) can adapt connection management
- Task 0005 (Config) needs SSE-specific settings
- Task 0006 (Testing) should test SSE transport
- Task 0007 (Docs) needs EventSource examples