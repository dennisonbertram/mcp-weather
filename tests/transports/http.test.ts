/**
 * Tests for HTTP transport handler
 * Following TDD methodology - tests are written before implementation
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { HttpTransportHandler } from '../../src/transports/http.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import axios, { AxiosError } from 'axios';
import type { HttpTransportOptions } from '../../src/transports/http.js';

describe('HttpTransportHandler', () => {
  describe('instantiation', () => {
    it('should create an instance with default options', () => {
      const handler = new HttpTransportHandler();
      expect(handler).toBeInstanceOf(HttpTransportHandler);
      expect(handler.getInfo().type).toBe('http');
      expect(handler.getInfo().status).toBe('stopped');
    });

    it('should accept custom options', () => {
      const options: HttpTransportOptions = {
        port: 8080,
        host: 'localhost',
        corsOrigins: ['http://example.com'],
        enableCompression: false,
        enableSecurity: false
      };
      
      const handler = new HttpTransportHandler(options);
      expect(handler).toBeInstanceOf(HttpTransportHandler);
    });
  });

  describe('server startup', () => {
    let handler: HttpTransportHandler;
    let mockServer: Server;
    const testPort = 3456;

    beforeEach(() => {
      handler = new HttpTransportHandler({ port: testPort });
      // Create a minimal mock MCP server
      mockServer = {
        connect: vi.fn().mockResolvedValue(undefined)
      } as any;
    });

    afterEach(async () => {
      // Clean up: stop the server if it's running
      if (handler.isRunning()) {
        await handler.stop();
      }
    });

    it('should start HTTP server on specified port', async () => {
      await handler.start(mockServer);
      
      // Verify server is running
      expect(handler.isRunning()).toBe(true);
      expect(handler.getInfo().status).toBe('running');
      
      // Try to connect to the server
      const response = await axios.get(`http://localhost:${testPort}/health`);
      expect(response.status).toBe(200);
    });

    it('should handle server startup errors gracefully', async () => {
      // Create two handlers on the same port to force a conflict
      const handler2 = new HttpTransportHandler({ port: testPort });
      
      await handler.start(mockServer);
      
      // Second server should fail to start
      await expect(handler2.start(mockServer)).rejects.toThrow();
      expect(handler2.getInfo().status).toBe('stopped');
    });
  });

  describe('MCP session management', () => {
    let handler: HttpTransportHandler;
    let mockServer: Server;
    const testPort = 3457;
    const baseUrl = `http://localhost:${testPort}`;

    beforeEach(async () => {
      handler = new HttpTransportHandler({ port: testPort });
      // Create a more complete mock MCP server
      mockServer = {
        connect: vi.fn().mockResolvedValue(undefined),
        onMessage: vi.fn(),
        send: vi.fn()
      } as any;
      await handler.start(mockServer);
    });

    afterEach(async () => {
      if (handler.isRunning()) {
        await handler.stop();
      }
    });

    it('should create a new session on initialize request', async () => {
      const initRequest = {
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {}
        },
        id: 1
      };

      const response = await axios.post(`${baseUrl}/mcp`, initRequest, {
        headers: { 'Content-Type': 'application/json' }
      });

      expect(response.status).toBe(200);
      expect(response.headers['mcp-session-id']).toBeDefined();
      expect(response.data).toHaveProperty('jsonrpc', '2.0');
      expect(response.data).toHaveProperty('id', 1);
      expect(response.data).toHaveProperty('result');
    });

    it('should reject non-initialize requests without session ID', async () => {
      const request = {
        jsonrpc: '2.0',
        method: 'tools/list',
        id: 2
      };

      try {
        await axios.post(`${baseUrl}/mcp`, request, {
          headers: { 'Content-Type': 'application/json' }
        });
        expect.fail('Should have thrown an error');
      } catch (error: any) {
        expect(error.response.status).toBe(400);
        expect(error.response.data.error.message).toContain('No session');
      }
    });

    it('should accept requests with valid session ID', async () => {
      // First, initialize to get a session
      const initRequest = {
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {}
        },
        id: 1
      };

      const initResponse = await axios.post(`${baseUrl}/mcp`, initRequest, {
        headers: { 'Content-Type': 'application/json' }
      });
      
      const sessionId = initResponse.headers['mcp-session-id'];
      expect(sessionId).toBeDefined();

      // Now make a request with the session ID
      const listRequest = {
        jsonrpc: '2.0',
        method: 'tools/list',
        id: 2
      };

      const listResponse = await axios.post(`${baseUrl}/mcp`, listRequest, {
        headers: {
          'Content-Type': 'application/json',
          'mcp-session-id': sessionId
        }
      });

      expect(listResponse.status).toBe(200);
      expect(listResponse.data).toHaveProperty('jsonrpc', '2.0');
      expect(listResponse.data).toHaveProperty('id', 2);
    });

    it('should reject requests with invalid session ID', async () => {
      const request = {
        jsonrpc: '2.0',
        method: 'tools/list',
        id: 2
      };

      try {
        await axios.post(`${baseUrl}/mcp`, request, {
          headers: {
            'Content-Type': 'application/json',
            'mcp-session-id': 'invalid-session-id'
          }
        });
        expect.fail('Should have thrown an error');
      } catch (error: any) {
        expect(error.response.status).toBe(404);
        expect(error.response.data.error.message).toContain('Session not found');
      }
    });

    it('should enforce maximum session limit', async () => {
      // Create a handler with a low max session limit
      const limitedHandler = new HttpTransportHandler({ 
        port: 3458, 
        maxSessions: 2 
      });
      await limitedHandler.start(mockServer);

      try {
        const initRequest = {
          jsonrpc: '2.0',
          method: 'initialize',
          params: {
            protocolVersion: '2025-03-26',
            capabilities: {}
          },
          id: 1
        };

        // Create first session
        const response1 = await axios.post('http://localhost:3458/mcp', initRequest);
        expect(response1.status).toBe(200);

        // Create second session
        const response2 = await axios.post('http://localhost:3458/mcp', { ...initRequest, id: 2 });
        expect(response2.status).toBe(200);

        // Try to create third session (should fail)
        try {
          await axios.post('http://localhost:3458/mcp', { ...initRequest, id: 3 });
          expect.fail('Should have thrown an error');
        } catch (error: any) {
          expect(error.response.status).toBe(503);
          expect(error.response.data.error.message).toContain('Maximum sessions reached');
        }
      } finally {
        await limitedHandler.stop();
      }
    });
  });
});