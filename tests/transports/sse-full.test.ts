/**
 * Comprehensive tests for SSE Transport Handler
 * Tests all SSE functionality including connections, messages, and lifecycle
 */

import { describe, it, expect, beforeAll, afterAll, vi, beforeEach, afterEach } from 'vitest';
import { SseTransportHandler } from '../../src/transports/sse.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import axios from 'axios';
// @ts-ignore - EventSource doesn't have proper TypeScript definitions  
const EventSourceModule = await import('eventsource');
const EventSource = EventSourceModule.EventSource || EventSourceModule.default;

describe('SSE Transport Handler - Full Tests', () => {
  let handler: SseTransportHandler;
  let server: Server;
  const basePort = 3470;
  
  beforeAll(async () => {
    handler = new SseTransportHandler({ 
      port: basePort, 
      maxConnections: 3,
      keepAliveInterval: 1000 // 1 second for testing
    });
    server = new Server({
      name: 'test-server',
      version: '1.0.0'
    });
    
    // Add test tools
    server.setRequestHandler({
      async listTools() {
        return {
          tools: [
            {
              name: 'test_tool',
              description: 'Test tool for SSE',
              inputSchema: {
                type: 'object',
                properties: {
                  message: { type: 'string' }
                }
              }
            }
          ]
        };
      },
      
      async callTool({ name, arguments: args }) {
        if (name === 'test_tool') {
          return {
            content: [{
              type: 'text',
              text: `Received: ${args.message}`
            }]
          };
        }
        throw new Error(`Unknown tool: ${name}`);
      }
    });
    
    await handler.start(server);
  });
  
  afterAll(async () => {
    await handler.stop();
  });
  
  describe('Connection Management', () => {
    it('should establish SSE connection with unique ID', async () => {
      const connectionId = await new Promise<string>((resolve, reject) => {
        const es = new EventSource(`http://localhost:${basePort}/sse`);
        
        es.onmessage = (event) => {
          const data = JSON.parse(event.data);
          if (data.type === 'connection' && data.id) {
            es.close();
            resolve(data.id);
          }
        };
        
        es.onerror = () => {
          es.close();
          reject(new Error('Connection failed'));
        };
        
        setTimeout(() => {
          es.close();
          reject(new Error('Timeout'));
        }, 5000);
      });
      
      expect(connectionId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    });
    
    it('should enforce maximum connection limit', async () => {
      const connections: any[] = [];
      
      // Create max connections
      for (let i = 0; i < 3; i++) {
        const es = new EventSource(`http://localhost:${basePort}/sse`);
        await new Promise((resolve) => {
          es.onopen = resolve;
          setTimeout(resolve, 100);
        });
        connections.push(es);
      }
      
      // Try to create one more - should fail
      try {
        await axios.get(`http://localhost:${basePort}/sse`);
      } catch (error: any) {
        expect(error.response.status).toBe(503);
        expect(error.response.data).toContain('Maximum connections reached');
      }
      
      // Clean up connections
      connections.forEach(es => es.close());
      await new Promise(resolve => setTimeout(resolve, 100));
    });
    
    it('should report connection info correctly', async () => {
      const es = new EventSource(`http://localhost:${basePort}/sse`);
      
      const connectionId = await new Promise<string>((resolve) => {
        es.onmessage = (event) => {
          const data = JSON.parse(event.data);
          if (data.type === 'connection' && data.id) {
            resolve(data.id);
          }
        };
      });
      
      const response = await axios.get(`http://localhost:${basePort}/connections`);
      expect(response.data.count).toBeGreaterThanOrEqual(1);
      expect(response.data.max).toBe(3);
      
      const conn = response.data.connections.find((c: any) => c.id === connectionId);
      expect(conn).toBeDefined();
      expect(conn.created).toBeDefined();
      expect(conn.lastActivity).toBeDefined();
      
      es.close();
      await new Promise(resolve => setTimeout(resolve, 100));
    });
  });
  
  describe('Message Handling', () => {
    let connectionId: string;
    let eventSource: any;
    
    beforeEach(async () => {
      eventSource = new EventSource(`http://localhost:${basePort}/sse`);
      connectionId = await new Promise((resolve) => {
        eventSource.onmessage = (event: any) => {
          const data = JSON.parse(event.data);
          if (data.type === 'connection' && data.id) {
            resolve(data.id);
          }
        };
      });
    });
    
    afterEach(() => {
      eventSource.close();
    });
    
    it('should handle initialize message', async () => {
      const response = await axios.post(`http://localhost:${basePort}/message`, {
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {}
        },
        id: 1
      }, {
        headers: {
          'X-Connection-Id': connectionId
        }
      });
      
      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('jsonrpc', '2.0');
      expect(response.data).toHaveProperty('id', 1);
      expect(response.data.result).toHaveProperty('protocolVersion');
      expect(response.data.result).toHaveProperty('capabilities');
    });
    
    it('should handle tools/list message', async () => {
      const response = await axios.post(`http://localhost:${basePort}/message`, {
        jsonrpc: '2.0',
        method: 'tools/list',
        id: 2
      }, {
        headers: {
          'X-Connection-Id': connectionId
        }
      });
      
      expect(response.status).toBe(200);
      expect(response.data.result).toHaveProperty('tools');
      expect(response.data.result.tools).toContainEqual(
        expect.objectContaining({
          name: 'test_tool',
          description: 'Test tool for SSE'
        })
      );
    });
    
    it('should handle tool call', async () => {
      const response = await axios.post(`http://localhost:${basePort}/message`, {
        jsonrpc: '2.0',
        method: 'tools/call',
        params: {
          name: 'test_tool',
          arguments: {
            message: 'Hello SSE'
          }
        },
        id: 3
      }, {
        headers: {
          'X-Connection-Id': connectionId
        }
      });
      
      expect(response.status).toBe(200);
      expect(response.data.result).toHaveProperty('content');
      expect(response.data.result.content[0]).toHaveProperty('text', 'Received: Hello SSE');
    });
    
    it('should reject messages without connection ID', async () => {
      try {
        await axios.post(`http://localhost:${basePort}/message`, {
          jsonrpc: '2.0',
          method: 'initialize',
          params: {},
          id: 4
        });
        expect.fail('Should have thrown error');
      } catch (error: any) {
        expect(error.response.status).toBe(400);
        expect(error.response.data.error.message).toContain('connection ID');
      }
    });
    
    it('should reject messages with invalid connection ID', async () => {
      try {
        await axios.post(`http://localhost:${basePort}/message`, {
          jsonrpc: '2.0',
          method: 'initialize',
          params: {},
          id: 5
        }, {
          headers: {
            'X-Connection-Id': 'invalid-id'
          }
        });
        expect.fail('Should have thrown error');
      } catch (error: any) {
        expect(error.response.status).toBe(400);
        expect(error.response.data.error.message).toContain('Invalid');
      }
    });
  });
  
  describe('Keep-Alive Mechanism', () => {
    it('should send keep-alive pings', async () => {
      const pings: string[] = [];
      const es = new EventSource(`http://localhost:${basePort}/sse`);
      
      // Listen for all events including comments (pings)
      const originalAddEventListener = es.addEventListener;
      es.addEventListener = function(type: string, listener: any) {
        if (type === 'message') {
          const wrappedListener = (event: any) => {
            if (event.data === ':ping') {
              pings.push('ping');
            }
            listener(event);
          };
          originalAddEventListener.call(this, type, wrappedListener);
        } else {
          originalAddEventListener.call(this, type, listener);
        }
      };
      
      // Wait for 3 seconds to receive at least 2 pings (interval is 1 second)
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      // We should have received at least 2 pings
      expect(pings.length).toBeGreaterThanOrEqual(2);
      
      es.close();
    });
  });
  
  describe('Disconnect Handling', () => {
    it('should handle explicit disconnect request', async () => {
      const es = new EventSource(`http://localhost:${basePort}/sse`);
      
      const connectionId = await new Promise<string>((resolve) => {
        es.onmessage = (event) => {
          const data = JSON.parse(event.data);
          if (data.type === 'connection' && data.id) {
            resolve(data.id);
          }
        };
      });
      
      // Disconnect explicitly
      const response = await axios.post(`http://localhost:${basePort}/disconnect`, {
        connectionId
      });
      
      expect(response.data).toHaveProperty('disconnected', true);
      expect(response.data).toHaveProperty('connectionId', connectionId);
      
      // Connection should be closed
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Try to use the connection - should fail
      try {
        await axios.post(`http://localhost:${basePort}/message`, {
          jsonrpc: '2.0',
          method: 'test',
          id: 6
        }, {
          headers: {
            'X-Connection-Id': connectionId
          }
        });
        expect.fail('Should have thrown error');
      } catch (error: any) {
        expect(error.response.status).toBe(400);
      }
      
      es.close();
    });
    
    it('should handle disconnect with header', async () => {
      const es = new EventSource(`http://localhost:${basePort}/sse`);
      
      const connectionId = await new Promise<string>((resolve) => {
        es.onmessage = (event) => {
          const data = JSON.parse(event.data);
          if (data.type === 'connection' && data.id) {
            resolve(data.id);
          }
        };
      });
      
      // Disconnect using header
      const response = await axios.post(`http://localhost:${basePort}/disconnect`, {}, {
        headers: {
          'X-Connection-Id': connectionId
        }
      });
      
      expect(response.data).toHaveProperty('disconnected', true);
      
      es.close();
    });
  });
  
  describe('Health Check', () => {
    it('should provide health status', async () => {
      const response = await axios.get(`http://localhost:${basePort}/health`);
      
      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('status', 'healthy');
      expect(response.data).toHaveProperty('transport', 'sse');
      expect(response.data).toHaveProperty('connections');
      expect(response.data).toHaveProperty('uptime');
      expect(response.data.config).toHaveProperty('port', basePort);
    });
  });
  
  describe('Error Handling', () => {
    it('should handle 404 for unknown endpoints', async () => {
      try {
        await axios.get(`http://localhost:${basePort}/unknown`);
        expect.fail('Should have thrown error');
      } catch (error: any) {
        expect(error.response.status).toBe(404);
        expect(error.response.data).toHaveProperty('error', 'Not found');
        expect(error.response.data).toHaveProperty('availableEndpoints');
      }
    });
    
    it('should handle invalid JSON in message', async () => {
      const es = new EventSource(`http://localhost:${basePort}/sse`);
      
      const connectionId = await new Promise<string>((resolve) => {
        es.onmessage = (event) => {
          const data = JSON.parse(event.data);
          if (data.type === 'connection' && data.id) {
            resolve(data.id);
          }
        };
      });
      
      try {
        await axios.post(`http://localhost:${basePort}/message`, 
          'invalid json',
          {
            headers: {
              'X-Connection-Id': connectionId,
              'Content-Type': 'application/json'
            }
          }
        );
        expect.fail('Should have thrown error');
      } catch (error: any) {
        expect(error.response.status).toBe(400);
      }
      
      es.close();
    });
  });
});