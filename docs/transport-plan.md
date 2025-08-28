# MCP Weather Server: HTTP/SSE Transport Integration Plan

## Executive Summary

This document outlines the plan to add HTTP and Server-Sent Events (SSE) transport support to the OpenWeatherMap MCP server, enabling web-based clients and broader integration capabilities while maintaining backward compatibility with the existing stdio transport.

## Current State Analysis

### Existing Implementation
- **Transport**: Stdio only (`StdioServerTransport`)
- **Architecture**: Single server class (`WeatherServer`) with stdio-specific initialization
- **Entry Point**: `src/index.ts` hardcoded to stdio transport
- **Capabilities**: 15 weather tools, 4 resources, comprehensive logging and error handling

### Limitations
- **Client Restriction**: Only supports command-line/subprocess clients
- **No Web Integration**: Cannot be used by browser-based applications
- **Limited Deployment**: Cannot run as a web service or API

## Transport Options Analysis

Based on MCP TypeScript SDK research, there are multiple transport options:

### 1. Streamable HTTP (Recommended - Modern)
- **Protocol Version**: 2025-03-26
- **Features**: Session management, bi-directional communication, SSE notifications
- **Use Cases**: Modern web applications, REST API integration
- **SDK Support**: `StreamableHTTPServerTransport`

### 2. Legacy SSE (Backward Compatibility)
- **Protocol Version**: 2024-11-05
- **Features**: Server-sent events with separate POST endpoints
- **Use Cases**: Compatibility with older MCP clients
- **SDK Support**: `SSEServerTransport`

### 3. Hybrid Approach (Best Practice)
- **Support Both**: Streamable HTTP + fallback to SSE
- **Client Compatibility**: Modern clients use HTTP, legacy clients use SSE
- **Future Proof**: Ready for protocol evolution

## Implementation Plan

### Phase 1: Multi-Transport Architecture Refactor

#### 1.1 Abstract Transport Layer
Create a transport-agnostic server architecture:

```typescript
// src/transports/base.ts
export abstract class BaseTransportHandler {
  abstract start(server: WeatherServer): Promise<void>;
  abstract stop(): Promise<void>;
  abstract getInfo(): TransportInfo;
}

// src/transports/stdio.ts
export class StdioTransportHandler extends BaseTransportHandler {
  // Current stdio implementation
}

// src/transports/http.ts
export class HttpTransportHandler extends BaseTransportHandler {
  // New HTTP implementation
}

// src/transports/hybrid.ts
export class HybridTransportHandler extends BaseTransportHandler {
  // HTTP + SSE compatibility
}
```

#### 1.2 Enhanced Server Class
Modify `WeatherServer` to be transport-agnostic:

```typescript
export class WeatherServer {
  async startWithTransport(transportHandler: BaseTransportHandler): Promise<void> {
    await transportHandler.start(this);
  }
}
```

#### 1.3 Dynamic Entry Point
Update `src/index.ts` to support multiple transports:

```typescript
async function main(): Promise<void> {
  const transport = detectTransport(process.argv);
  const handler = createTransportHandler(transport);
  await server.startWithTransport(handler);
}

function detectTransport(args: string[]): 'stdio' | 'http' | 'hybrid' {
  if (args.includes('--http')) return 'http';
  if (args.includes('--hybrid')) return 'hybrid';
  return 'stdio'; // default
}
```

### Phase 2: HTTP Transport Implementation

#### 2.1 Streamable HTTP Server
Implement modern Streamable HTTP transport:

```typescript
// src/transports/http.ts
export class HttpTransportHandler extends BaseTransportHandler {
  private app: express.Application;
  private server: http.Server;
  private transports: Record<string, StreamableHTTPServerTransport> = {};

  async start(weatherServer: WeatherServer): Promise<void> {
    this.app = express();
    this.app.use(express.json());
    this.app.use(cors({
      origin: '*',
      exposedHeaders: ['Mcp-Session-Id'],
      allowedHeaders: ['Content-Type', 'mcp-session-id'],
    }));

    // POST /mcp - Client-to-server communication
    this.app.post('/mcp', this.handleMcpRequest.bind(this));
    
    // GET /mcp - Server-to-client notifications (SSE)
    this.app.get('/mcp', this.handleSseNotifications.bind(this));
    
    // DELETE /mcp - Session termination
    this.app.delete('/mcp', this.handleSessionTermination.bind(this));

    // Health check endpoint
    this.app.get('/health', this.handleHealthCheck.bind(this));

    const port = process.env.MCP_HTTP_PORT || 3000;
    this.server = this.app.listen(port);
  }
}
```

#### 2.2 Session Management
Implement robust session handling:

```typescript
interface McpSession {
  id: string;
  transport: StreamableHTTPServerTransport;
  created: Date;
  lastActivity: Date;
}

class SessionManager {
  private sessions = new Map<string, McpSession>();
  
  createSession(): McpSession {
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      enableDnsRebindingProtection: true,
      allowedHosts: ['127.0.0.1', 'localhost'],
    });
    
    const session: McpSession = {
      id: transport.sessionId!,
      transport,
      created: new Date(),
      lastActivity: new Date()
    };
    
    this.sessions.set(session.id, session);
    return session;
  }
}
```

#### 2.3 Request Routing
Handle different HTTP methods and endpoints:

```typescript
private async handleMcpRequest(req: Request, res: Response): Promise<void> {
  try {
    const sessionId = req.headers['mcp-session-id'] as string;
    let session: McpSession;

    if (sessionId && this.sessionManager.hasSession(sessionId)) {
      session = this.sessionManager.getSession(sessionId);
    } else if (isInitializeRequest(req.body)) {
      session = this.sessionManager.createSession();
      await this.weatherServer.connect(session.transport);
    } else {
      res.status(400).json({
        jsonrpc: '2.0',
        error: { code: -32000, message: 'Bad Request: No valid session' },
        id: null,
      });
      return;
    }

    await session.transport.handleRequest(req, res, req.body);
  } catch (error) {
    this.handleError(res, error);
  }
}
```

### Phase 3: SSE Transport Implementation

#### 3.1 Legacy SSE Support
Implement backward-compatible SSE transport:

```typescript
// src/transports/sse.ts
export class SSETransportHandler extends BaseTransportHandler {
  private app: express.Application;
  private sseTransports: Record<string, SSEServerTransport> = {};

  async start(weatherServer: WeatherServer): Promise<void> {
    this.app = express();
    
    // GET /sse - SSE connection endpoint
    this.app.get('/sse', this.handleSseConnection.bind(this));
    
    // POST /messages - Legacy message endpoint
    this.app.post('/messages', this.handleLegacyMessage.bind(this));
  }

  private async handleSseConnection(req: Request, res: Response): Promise<void> {
    const transport = new SSEServerTransport('/messages', res);
    this.sseTransports[transport.sessionId] = transport;
    
    res.on("close", () => {
      delete this.sseTransports[transport.sessionId];
    });
    
    await this.weatherServer.connect(transport);
  }
}
```

### Phase 4: Hybrid Transport (Backward Compatibility)

#### 4.1 Multi-Protocol Server
Implement server supporting both modern and legacy protocols:

```typescript
// src/transports/hybrid.ts
export class HybridTransportHandler extends BaseTransportHandler {
  private httpHandler: HttpTransportHandler;
  private sseHandler: SSETransportHandler;

  async start(weatherServer: WeatherServer): Promise<void> {
    const app = express();
    
    // Modern Streamable HTTP endpoints
    app.all('/mcp', this.handleStreamableHttp.bind(this));
    
    // Legacy SSE endpoints
    app.get('/sse', this.handleLegacySse.bind(this));
    app.post('/messages', this.handleLegacyMessages.bind(this));
    
    // API documentation endpoint
    app.get('/', this.handleApiDocs.bind(this));
  }
}
```

### Phase 5: Configuration and Deployment

#### 5.1 Environment Configuration
Extend configuration system:

```typescript
// src/config.ts
interface TransportConfig {
  type: 'stdio' | 'http' | 'sse' | 'hybrid';
  http?: {
    port: number;
    host: string;
    cors: {
      origins: string[];
      credentials: boolean;
    };
    security: {
      enableDnsRebindingProtection: boolean;
      allowedHosts: string[];
    };
  };
  sse?: {
    legacyMode: boolean;
    keepAlive: number;
  };
}
```

#### 5.2 Docker Configuration
Create Docker setup for web deployment:

```dockerfile
# Dockerfile.http
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY dist ./dist
EXPOSE 3000
CMD ["node", "dist/index.js", "--http"]
```

### Phase 6: Testing Strategy

#### 6.1 Transport-Specific Tests
Create comprehensive test suites:

```typescript
// tests/transports/http.test.ts
describe('HTTP Transport', () => {
  test('should handle MCP initialize request', async () => {
    const response = await request(app)
      .post('/mcp')
      .send({
        jsonrpc: '2.0',
        method: 'initialize',
        params: { capabilities: {} },
        id: 1
      });
    
    expect(response.status).toBe(200);
    expect(response.headers['mcp-session-id']).toBeDefined();
  });
});
```

#### 6.2 Integration Tests
Test end-to-end functionality:

```typescript
// tests/integration/weather-http.test.ts
describe('Weather Tools over HTTP', () => {
  test('should get current weather via HTTP transport', async () => {
    // Initialize session
    const initResponse = await initializeHttpSession();
    const sessionId = initResponse.headers['mcp-session-id'];

    // Call weather tool
    const toolResponse = await request(app)
      .post('/mcp')
      .set('mcp-session-id', sessionId)
      .send({
        jsonrpc: '2.0',
        method: 'tools/call',
        params: { name: 'get_current_weather', arguments: { location: 'London' } },
        id: 2
      });

    expect(toolResponse.body.result.content[0].text).toContain('London');
  });
});
```

### Phase 7: Documentation and Examples

#### 7.1 Transport Usage Examples
Document all transport options:

```markdown
## Using HTTP Transport

### Start HTTP Server
```bash
npm run build
node dist/index.js --http --port=3000
```

### Client Connection Example
```javascript
const client = new Client({ name: 'weather-client', version: '1.0.0' });
const transport = new StreamableHTTPClientTransport(
  new URL('http://localhost:3000/mcp')
);
await client.connect(transport);
```
```

#### 7.2 API Documentation
Create OpenAPI specification for HTTP endpoints:

```yaml
# docs/openapi.yaml
openapi: 3.0.0
info:
  title: OpenWeatherMap MCP Server
  version: 1.0.0
paths:
  /mcp:
    post:
      summary: MCP JSON-RPC endpoint
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/JsonRpcRequest'
```

## Implementation Timeline

### Week 1: Architecture Refactoring
- [ ] Abstract transport layer
- [ ] Refactor server class for transport independence
- [ ] Update entry point for multi-transport support

### Week 2: HTTP Transport
- [ ] Implement Streamable HTTP transport handler
- [ ] Add session management
- [ ] Create request routing and error handling

### Week 3: SSE and Hybrid Support  
- [ ] Implement legacy SSE transport
- [ ] Create hybrid transport handler
- [ ] Add backward compatibility layer

### Week 4: Testing and Documentation
- [ ] Comprehensive transport tests
- [ ] Integration testing
- [ ] Documentation and examples
- [ ] Docker configurations

## Benefits

### Immediate Benefits
- **Web Integration**: Support browser-based MCP clients
- **API Access**: RESTful interface for weather data
- **Scalability**: Deploy as web service with load balancing

### Long-term Benefits
- **Protocol Evolution**: Ready for future MCP transport updates
- **Client Ecosystem**: Support diverse client implementations
- **Production Deployment**: Enterprise-ready with session management

## Migration Strategy

### Backward Compatibility
- Default behavior remains stdio transport
- Existing stdio clients continue working unchanged
- New transports are opt-in via command-line flags

### Gradual Adoption
1. **Phase 1**: Stdio clients continue as-is
2. **Phase 2**: Web clients can connect via HTTP
3. **Phase 3**: Legacy MCP clients use SSE fallback
4. **Phase 4**: Full ecosystem support

## Success Metrics

- [ ] All existing stdio functionality preserved
- [ ] HTTP transport supports all 15 weather tools
- [ ] SSE transport provides backward compatibility
- [ ] Session management handles concurrent clients
- [ ] Performance comparable to stdio transport
- [ ] Comprehensive test coverage (>90%)
- [ ] Production-ready deployment examples

---

**Implementation Status**: Planning Complete ✅
**Next Step**: Begin Phase 1 architecture refactoring