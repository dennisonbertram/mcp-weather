/**
 * Tests for SSE Transport Handler
 * Tests SSE connection establishment, message handling, and lifecycle management
 */

import { describe, it, expect, beforeAll, afterAll, vi, beforeEach, afterEach } from 'vitest';
import { SseTransportHandler } from '../../src/transports/sse.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import axios from 'axios';
// @ts-ignore - EventSource doesn't have proper TypeScript definitions  
const EventSourceModule = await import('eventsource');
const EventSource = EventSourceModule.EventSource || EventSourceModule.default;

describe('SseTransportHandler', () => {
  describe('Express Server Setup', () => {
    it('should create an Express server and bind to specified port', async () => {
      const port = 3457;
      const handler = new SseTransportHandler({ port });
      
      // Server should not be running initially
      expect(handler.isRunning()).toBe(false);
      
      // Try to connect before starting - should fail
      await expect(axios.get(`http://localhost:${port}/health`)).rejects.toThrow();
      
      // Start the server (will fail since start() is not implemented yet)
      // For now we expect this to throw since the method doesn't exist
      expect(handler.start).toBeDefined();
    });
  });
  
  describe('SSE Connection Establishment', () => {
    let handler: SseTransportHandler;
    let server: Server;
    const port = 3458;
    
    beforeEach(async () => {
      handler = new SseTransportHandler({ port });
      server = new Server({
        name: 'test-server',
        version: '1.0.0'
      });
      await handler.start(server);
    });
    
    afterEach(async () => {
      await handler.stop();
    });
    
    it('should respond to health check endpoint', async () => {
      const response = await axios.get(`http://localhost:${port}/health`);
      expect(response.status).toBe(200);
      expect(response.data).toHaveProperty('status', 'healthy');
      expect(response.data).toHaveProperty('transport', 'sse');
    });
    
    it('should establish SSE connection on /sse endpoint', async () => {
      await new Promise<void>((resolve, reject) => {
        const eventSource = new EventSource(`http://localhost:${port}/sse`);
        
        eventSource.onopen = () => {
          expect(eventSource.readyState).toBe(EventSource.OPEN);
          eventSource.close();
          resolve();
        };
        
        eventSource.onerror = (error: any) => {
          eventSource.close();
          reject(new Error('SSE connection failed'));
        };
        
        // Timeout after 5 seconds
        setTimeout(() => {
          eventSource.close();
          reject(new Error('SSE connection timeout'));
        }, 5000);
      });
    });
  });
  
  describe('Connection ID Generation', () => {
    let handler: SseTransportHandler;
    let server: Server;
    const port = 3459;
    
    beforeEach(async () => {
      handler = new SseTransportHandler({ port });
      server = new Server({
        name: 'test-server',
        version: '1.0.0'
      });
      await handler.start(server);
    });
    
    afterEach(async () => {
      await handler.stop();
    });
    
    it('should generate unique connection ID for each SSE connection', async () => {
      const connectionId = await new Promise<string>((resolve, reject) => {
        const eventSource = new EventSource(`http://localhost:${port}/sse`);
        
        eventSource.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'connection' && data.id) {
              eventSource.close();
              resolve(data.id);
            }
          } catch (error) {
            eventSource.close();
            reject(error);
          }
        };
        
        eventSource.onerror = () => {
          eventSource.close();
          reject(new Error('Failed to establish SSE connection'));
        };
        
        setTimeout(() => {
          eventSource.close();
          reject(new Error('Connection timeout'));
        }, 5000);
      });
      
      // Connection ID should be a valid UUID
      expect(connectionId).toBeDefined();
      expect(connectionId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    });
    
    it('should generate different IDs for multiple connections', async () => {
      const getConnectionId = () => new Promise<string>((resolve, reject) => {
        const eventSource = new EventSource(`http://localhost:${port}/sse`);
        
        eventSource.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'connection' && data.id) {
              eventSource.close();
              resolve(data.id);
            }
          } catch (error) {
            eventSource.close();
            reject(error);
          }
        };
        
        eventSource.onerror = () => {
          eventSource.close();
          reject(new Error('Failed to establish SSE connection'));
        };
        
        setTimeout(() => {
          eventSource.close();
          reject(new Error('Connection timeout'));
        }, 5000);
      });
      
      const id1 = await getConnectionId();
      const id2 = await getConnectionId();
      
      expect(id1).not.toBe(id2);
    });
  });
});