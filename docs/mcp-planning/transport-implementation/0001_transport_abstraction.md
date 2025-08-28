# Task 0001: Transport Abstraction Layer

## Overview
Create an abstract transport layer that decouples the WeatherServer from specific transport implementations, enabling support for multiple transport types (stdio, HTTP, SSE) without modifying core server logic.

## Dependencies
- **Prerequisites**: None (this is the foundation task)
- **Blocks**: Tasks 0002, 0003, 0004 (all transport implementations depend on this)

## Implementation Requirements

### 1. Abstract Base Class: BaseTransportHandler
Create abstract transport handler that all transports will extend.

**File**: `src/transports/base.ts`

**Implementation Requirements**:
```typescript
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';

export interface TransportInfo {
  type: 'stdio' | 'http' | 'sse' | 'hybrid';
  status: 'starting' | 'running' | 'stopping' | 'stopped';
  startedAt?: Date;
  config?: Record<string, any>;
}

export interface TransportOptions {
  // Common options for all transports
  debug?: boolean;
  logLevel?: string;
}

export abstract class BaseTransportHandler {
  protected info: TransportInfo;
  protected options: TransportOptions;
  protected transport?: Transport;

  constructor(type: TransportInfo['type'], options?: TransportOptions) {
    this.info = { type, status: 'stopped' };
    this.options = options || {};
  }

  // Abstract methods that must be implemented
  abstract createTransport(): Promise<Transport>;
  abstract start(server: Server): Promise<void>;
  abstract stop(): Promise<void>;
  
  // Common methods
  getInfo(): TransportInfo {
    return { ...this.info };
  }
  
  isRunning(): boolean {
    return this.info.status === 'running';
  }
}
```

### 2. Refactor StdioTransportHandler
Move existing stdio logic into transport handler.

**File**: `src/transports/stdio.ts`

**Implementation Requirements**:
```typescript
import { BaseTransportHandler } from './base.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { logger } from '../logger.js';

export class StdioTransportHandler extends BaseTransportHandler {
  constructor(options?: TransportOptions) {
    super('stdio', options);
  }

  async createTransport(): Promise<StdioServerTransport> {
    return new StdioServerTransport();
  }

  async start(server: Server): Promise<void> {
    this.info.status = 'starting';
    logger.info('Starting stdio transport');
    
    try {
      this.transport = await this.createTransport();
      await server.connect(this.transport);
      
      this.info.status = 'running';
      this.info.startedAt = new Date();
      logger.info('Stdio transport started successfully');
    } catch (error) {
      this.info.status = 'stopped';
      logger.error('Failed to start stdio transport', { error });
      throw error;
    }
  }

  async stop(): Promise<void> {
    this.info.status = 'stopping';
    logger.info('Stopping stdio transport');
    
    try {
      await this.transport?.close();
      this.info.status = 'stopped';
      logger.info('Stdio transport stopped');
    } catch (error) {
      logger.error('Error stopping stdio transport', { error });
      throw error;
    }
  }
}
```

### 3. Transport Factory
Create factory for instantiating transport handlers.

**File**: `src/transports/factory.ts`

**Implementation Requirements**:
```typescript
import { BaseTransportHandler } from './base.js';
import { StdioTransportHandler } from './stdio.js';
// Future imports for HTTP, SSE handlers

export type TransportType = 'stdio' | 'http' | 'sse' | 'hybrid';

export interface TransportConfig {
  type: TransportType;
  options?: Record<string, any>;
}

export class TransportFactory {
  static create(config: TransportConfig): BaseTransportHandler {
    switch (config.type) {
      case 'stdio':
        return new StdioTransportHandler(config.options);
      
      // Placeholders for future transports
      case 'http':
        throw new Error('HTTP transport not yet implemented (see task 0002)');
      
      case 'sse':
        throw new Error('SSE transport not yet implemented (see task 0003)');
      
      case 'hybrid':
        throw new Error('Hybrid transport not yet implemented');
      
      default:
        throw new Error(`Unknown transport type: ${config.type}`);
    }
  }

  static detectFromArgs(args: string[]): TransportType {
    // Parse command-line arguments for transport type
    if (args.includes('--http')) return 'http';
    if (args.includes('--sse')) return 'sse';
    if (args.includes('--hybrid')) return 'hybrid';
    if (args.includes('--stdio')) return 'stdio';
    
    // Default to stdio for backward compatibility
    return 'stdio';
  }

  static parseTransportArgs(args: string[]): TransportConfig {
    const type = this.detectFromArgs(args);
    const options: Record<string, any> = {};
    
    // Parse transport-specific options
    const portIndex = args.indexOf('--port');
    if (portIndex !== -1 && args[portIndex + 1]) {
      options.port = parseInt(args[portIndex + 1], 10);
    }
    
    const hostIndex = args.indexOf('--host');
    if (hostIndex !== -1 && args[hostIndex + 1]) {
      options.host = args[hostIndex + 1];
    }
    
    if (args.includes('--debug')) {
      options.debug = true;
    }
    
    return { type, options };
  }
}
```

### 4. Refactor WeatherServer
Update server to work with transport handlers.

**File Modifications**: `src/server.ts`

**Changes Required**:
```typescript
// Add new imports
import { BaseTransportHandler } from './transports/base.js';

// Modify the class
export class WeatherServer {
  private server: Server;
  private transportHandler?: BaseTransportHandler;
  // ... existing properties

  // Remove the old start method that takes Transport
  // Add new method that takes TransportHandler
  async startWithTransport(handler: BaseTransportHandler): Promise<void> {
    logger.info('Starting WeatherServer with transport', { 
      type: handler.getInfo().type 
    });
    
    this.transportHandler = handler;
    await handler.start(this.server);
    
    logger.info('WeatherServer started successfully');
  }

  // Update stop method
  async stop(): Promise<void> {
    logger.info('Stopping WeatherServer');
    
    if (this.transportHandler) {
      await this.transportHandler.stop();
    }
    
    logger.info('WeatherServer stopped');
  }

  // Add method to get transport info
  getTransportInfo(): TransportInfo | null {
    return this.transportHandler?.getInfo() || null;
  }
}
```

### 5. Update Entry Point
Refactor main entry point to use transport factory.

**File Modifications**: `src/index.ts`

**Changes Required**:
```typescript
import { WeatherServer } from './server.js';
import { TransportFactory } from './transports/factory.js';
import { logger } from './logger.js';
import { validateConfig } from './config.js';

async function main(): Promise<void> {
  try {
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
    // ... existing error handling
    process.exit(1);
  }
}
```

### 6. Add Transport Index File
Create barrel export for transports module.

**File**: `src/transports/index.ts`

```typescript
export * from './base.js';
export * from './stdio.js';
export * from './factory.js';
// Future exports for http.js, sse.js, etc.
```

## Testing Strategy

### Phase 1: Unit Tests
Create unit tests for transport abstraction.

**File**: `tests/transports/base.test.ts`
```typescript
import { describe, it, expect } from 'vitest';
import { StdioTransportHandler } from '../../src/transports/stdio';

describe('BaseTransportHandler', () => {
  it('should track transport status lifecycle', async () => {
    const handler = new StdioTransportHandler();
    expect(handler.getInfo().status).toBe('stopped');
    expect(handler.isRunning()).toBe(false);
    // More tests...
  });
});
```

**File**: `tests/transports/factory.test.ts`
```typescript
describe('TransportFactory', () => {
  it('should detect transport type from args', () => {
    expect(TransportFactory.detectFromArgs([])).toBe('stdio');
    expect(TransportFactory.detectFromArgs(['--http'])).toBe('http');
    expect(TransportFactory.detectFromArgs(['--sse'])).toBe('sse');
  });
  
  it('should parse transport configuration', () => {
    const config = TransportFactory.parseTransportArgs([
      '--http', '--port', '3000', '--debug'
    ]);
    expect(config.type).toBe('http');
    expect(config.options?.port).toBe(3000);
    expect(config.options?.debug).toBe(true);
  });
});
```

### Phase 2: Integration Tests
Test refactored stdio transport maintains functionality.

**Command**: Test existing stdio functionality still works
```bash
# Build the project
npm run build

# Test default stdio transport
echo '{"jsonrpc":"2.0","method":"initialize","params":{"capabilities":{}},"id":1}' | node dist/index.js

# Test explicit stdio flag
echo '{"jsonrpc":"2.0","method":"tools/list","id":2}' | node dist/index.js --stdio

# Verify transport detection
node dist/index.js --http 2>&1 | grep "HTTP transport not yet implemented"
```

### Phase 3: Backward Compatibility Tests
Ensure existing scripts and integrations continue working.

```bash
# Run existing MCP test script
npm run test:mcp

# Verify no breaking changes
npm test
```

## Success Criteria
- [ ] BaseTransportHandler abstract class implemented
- [ ] StdioTransportHandler refactored and working
- [ ] TransportFactory correctly detects and creates transports
- [ ] WeatherServer decoupled from specific transport
- [ ] Entry point supports transport selection via CLI args
- [ ] All existing stdio tests pass without modification
- [ ] Transport type can be selected at runtime
- [ ] Proper error messages for unimplemented transports
- [ ] Transport status tracking and lifecycle management
- [ ] Comprehensive unit tests for new abstractions

## Error Handling
- Invalid transport type: Clear error message with available options
- Transport initialization failure: Graceful fallback to stdio with warning
- Missing transport dependencies: Helpful error suggesting installation
- Runtime transport errors: Logged with transport type context

## Performance Considerations
- Zero overhead for stdio transport (no regression)
- Lazy loading of transport modules (only load what's needed)
- Minimal memory footprint for transport abstraction
- Fast transport detection from CLI args

## Security Considerations
- Transport options validation before use
- No sensitive data in transport info/status
- Secure defaults for all transport types
- Transport-specific security to be handled in respective implementations

## Documentation Requirements
Update the following documentation:
- README.md: Add transport selection instructions
- DEVELOPMENT.md: Document new transport architecture
- API docs: Include transport abstraction details

## Completion Checklist
- [ ] All abstract base files created
- [ ] Stdio transport refactored
- [ ] Factory pattern implemented
- [ ] WeatherServer updated
- [ ] Entry point modified
- [ ] All existing tests pass
- [ ] New unit tests created
- [ ] Integration tested with stdio
- [ ] Documentation updated
- [ ] Code reviewed and cleaned

## Notes for Parallel Development
Once this task is complete:
- Task 0002 can implement HttpTransportHandler
- Task 0003 can implement SseTransportHandler
- Task 0004 can extend base class for session management
- Task 0005 can add transport-specific configuration