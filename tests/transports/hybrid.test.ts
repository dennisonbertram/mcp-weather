/**
 * Tests for HybridTransportHandler
 * Validates hybrid transport that supports both HTTP and SSE
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { HybridTransportHandler } from '../../src/transports/hybrid';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import request from 'supertest';
import EventSource from 'eventsource';

// Mock dependencies
vi.mock('../../src/logger', () => ({
  logger: {
    info: vi.fn(),
    debug: vi.fn(),
    error: vi.fn(),
    warn: vi.fn()
  },
  createLogger: vi.fn(() => ({
    info: vi.fn(),
    debug: vi.fn(),
    error: vi.fn(),
    warn: vi.fn()
  }))
}));

describe('HybridTransportHandler', () => {
  let transport: HybridTransportHandler;
  let mockServer: Server;
  let app: any;

  beforeEach(() => {
    mockServer = {
      connect: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
      onerror: null,
      setRequestHandler: vi.fn()
    } as any;

    transport = new HybridTransportHandler({
      httpPort: 3002,
      ssePort: 3003,
      host: '127.0.0.1'
    });
  });

  afterEach(async () => {
    if (transport) {
      await transport.stop();
    }
  });

  describe('initialization', () => {
    it('should create handler with hybrid type', () => {
      const info = transport.getInfo();
      expect(info.type).toBe('hybrid');
      expect(info.status).toBe('stopped');
    });

    it('should accept configuration options', () => {
      const customTransport = new HybridTransportHandler({
        httpPort: 4000,
        ssePort: 4001,
        host: 'localhost',
        corsOrigins: ['http://localhost:3000'],
        enableSecurity: true
      });
      
      const info = customTransport.getInfo();
      expect(info.type).toBe('hybrid');
    });
  });

  describe('start', () => {
    it('should start both HTTP and SSE servers', async () => {
      await transport.start(mockServer);
      
      const info = transport.getInfo();
      expect(info.status).toBe('running');
      expect(info.config?.httpPort).toBe(3002);
      expect(info.config?.ssePort).toBe(3003);
      expect(info.startedAt).toBeDefined();
    });

    it('should handle HTTP requests on HTTP port', async () => {
      await transport.start(mockServer);
      app = (transport as any).httpApp;
      
      const response = await request(app)
        .get('/health')
        .expect(200);
      
      expect(response.body).toMatchObject({
        status: 'healthy',
        transport: 'hybrid',
        services: {
          http: { status: 'running', port: 3002 },
          sse: { status: 'running', port: 3003 }
        }
      });
    });

    it('should handle SSE connections on SSE port', async () => {
      await transport.start(mockServer);
      
      // Verify SSE endpoint is accessible
      const sseApp = (transport as any).sseApp;
      const response = await request(sseApp)
        .get('/health')
        .expect(200);
      
      expect(response.body).toMatchObject({
        status: 'healthy',
        transport: 'sse'
      });
    });
  });

  describe('stop', () => {
    it('should stop both HTTP and SSE servers', async () => {
      await transport.start(mockServer);
      await transport.stop();
      
      const info = transport.getInfo();
      expect(info.status).toBe('stopped');
    });

    it('should clean up resources', async () => {
      await transport.start(mockServer);
      const httpApp = (transport as any).httpApp;
      const sseApp = (transport as any).sseApp;
      
      await transport.stop();
      
      // Verify servers are stopped
      expect((transport as any).httpServer).toBeUndefined();
      expect((transport as any).sseServer).toBeUndefined();
    });
  });

  describe('transport switching', () => {
    it('should route HTTP MCP requests to HTTP handler', async () => {
      await transport.start(mockServer);
      const httpApp = (transport as any).httpApp;
      
      const response = await request(httpApp)
        .post('/mcp')
        .send({
          jsonrpc: '2.0',
          method: 'initialize',
          params: {},
          id: 1
        })
        .expect(200);
      
      // Verify request was handled
      expect(mockServer.connect).toHaveBeenCalled();
    });

    it('should route SSE connections to SSE handler', async () => {
      await transport.start(mockServer);
      const sseApp = (transport as any).sseApp;
      
      const response = await request(sseApp)
        .get('/sse')
        .set('Accept', 'text/event-stream')
        .expect(200);
      
      expect(response.headers['content-type']).toContain('text/event-stream');
    });
  });

  describe('session management', () => {
    it('should share sessions between HTTP and SSE', async () => {
      await transport.start(mockServer);
      
      // Create session via HTTP
      const httpApp = (transport as any).httpApp;
      const httpResponse = await request(httpApp)
        .post('/mcp')
        .send({
          jsonrpc: '2.0',
          method: 'initialize',
          params: {},
          id: 1
        });
      
      const sessionId = httpResponse.headers['mcp-session-id'];
      expect(sessionId).toBeDefined();
      
      // Access same session via SSE
      const sseApp = (transport as any).sseApp;
      const sseResponse = await request(sseApp)
        .get('/sse')
        .set('mcp-session-id', sessionId)
        .set('Accept', 'text/event-stream');
      
      expect(sseResponse.status).toBe(200);
    });
  });

  describe('error handling', () => {
    it('should handle HTTP server startup errors', async () => {
      const errorTransport = new HybridTransportHandler({
        httpPort: -1, // Invalid port
        ssePort: 3003
      });
      
      await expect(errorTransport.start(mockServer)).rejects.toThrow();
    });

    it('should handle SSE server startup errors', async () => {
      const errorTransport = new HybridTransportHandler({
        httpPort: 3002,
        ssePort: -1 // Invalid port
      });
      
      await expect(errorTransport.start(mockServer)).rejects.toThrow();
    });
  });

  describe('configuration', () => {
    it('should apply security middleware when enabled', async () => {
      const secureTransport = new HybridTransportHandler({
        httpPort: 3002,
        ssePort: 3003,
        enableSecurity: true
      });
      
      await secureTransport.start(mockServer);
      
      // Security headers should be applied
      const httpApp = (secureTransport as any).httpApp;
      const response = await request(httpApp).get('/health');
      
      expect(response.headers).toHaveProperty('x-frame-options');
    });

    it('should apply CORS configuration', async () => {
      const corsTransport = new HybridTransportHandler({
        httpPort: 3002,
        ssePort: 3003,
        corsOrigins: ['http://example.com']
      });
      
      await corsTransport.start(mockServer);
      
      const httpApp = (corsTransport as any).httpApp;
      const response = await request(httpApp)
        .get('/health')
        .set('Origin', 'http://example.com');
      
      expect(response.headers['access-control-allow-origin']).toBe('http://example.com');
    });
  });
});