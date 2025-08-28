/**
 * Tests for WeatherServer with transport abstraction
 * Validates server works with transport handlers
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { WeatherServer } from '../src/server';
import { BaseTransportHandler, TransportInfo } from '../src/transports/base';
import { StdioTransportHandler } from '../src/transports/stdio';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';

// Mock the MCP SDK
vi.mock('@modelcontextprotocol/sdk/server/index.js', () => ({
  Server: vi.fn()
}));

vi.mock('@modelcontextprotocol/sdk/server/stdio.js', () => ({
  StdioServerTransport: vi.fn().mockImplementation(() => ({
    close: vi.fn().mockResolvedValue(undefined)
  }))
}));

describe('WeatherServer with Transport Handlers', () => {
  let server: WeatherServer;
  let mockMcpServer: any;
  let transportHandler: BaseTransportHandler;

  beforeEach(() => {
    vi.clearAllMocks();
    mockMcpServer = {
      setRequestHandler: vi.fn(),
      connect: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
      onerror: undefined
    };
    (Server as any).mockImplementation(() => mockMcpServer);
    
    server = new WeatherServer();
    transportHandler = new StdioTransportHandler();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('startWithTransport', () => {
    it('should start server with transport handler', async () => {
      await server.startWithTransport(transportHandler);
      
      expect(mockMcpServer.connect).toHaveBeenCalled();
      expect(transportHandler.isRunning()).toBe(true);
    });

    it('should store transport handler reference', async () => {
      await server.startWithTransport(transportHandler);
      
      const info = server.getTransportInfo();
      expect(info).not.toBeNull();
      expect(info?.type).toBe('stdio');
      expect(info?.status).toBe('running');
    });

    it('should handle different transport types', async () => {
      // Create a mock transport handler with different type
      const mockHandler = {
        getInfo: () => ({ type: 'http', status: 'stopped' } as TransportInfo),
        start: vi.fn().mockResolvedValue(undefined),
        stop: vi.fn().mockResolvedValue(undefined),
        isRunning: () => false
      } as any;
      
      await server.startWithTransport(mockHandler);
      
      expect(mockHandler.start).toHaveBeenCalledWith(mockMcpServer);
      const info = server.getTransportInfo();
      expect(info?.type).toBe('http');
    });

    it('should propagate transport start errors', async () => {
      const errorHandler = {
        getInfo: () => ({ type: 'stdio', status: 'stopped' } as TransportInfo),
        start: vi.fn().mockRejectedValue(new Error('Transport failed')),
        stop: vi.fn(),
        isRunning: () => false
      } as any;
      
      await expect(server.startWithTransport(errorHandler)).rejects.toThrow('Transport failed');
    });
  });

  describe('stop with transport', () => {
    it('should stop transport handler when stopping server', async () => {
      const stopSpy = vi.spyOn(transportHandler, 'stop');
      
      await server.startWithTransport(transportHandler);
      await server.stop();
      
      expect(stopSpy).toHaveBeenCalled();
      expect(mockMcpServer.close).toHaveBeenCalled();
    });

    it('should handle stop when no transport is set', async () => {
      // Don't start with transport
      await expect(server.stop()).resolves.not.toThrow();
      expect(mockMcpServer.close).toHaveBeenCalled();
    });

    it('should propagate transport stop errors', async () => {
      const errorHandler = {
        getInfo: () => ({ type: 'stdio', status: 'running' } as TransportInfo),
        start: vi.fn().mockResolvedValue(undefined),
        stop: vi.fn().mockRejectedValue(new Error('Stop failed')),
        isRunning: () => true
      } as any;
      
      await server.startWithTransport(errorHandler);
      await expect(server.stop()).rejects.toThrow('Stop failed');
    });
  });

  describe('getTransportInfo', () => {
    it('should return null when no transport is set', () => {
      const info = server.getTransportInfo();
      expect(info).toBeNull();
    });

    it('should return transport info after starting', async () => {
      await server.startWithTransport(transportHandler);
      
      const info = server.getTransportInfo();
      expect(info).not.toBeNull();
      expect(info?.type).toBe('stdio');
      expect(info?.status).toBe('running');
      expect(info?.startedAt).toBeInstanceOf(Date);
    });

    it('should return updated info after stopping', async () => {
      await server.startWithTransport(transportHandler);
      await server.stop();
      
      const info = server.getTransportInfo();
      expect(info?.status).toBe('stopped');
    });
  });

  describe('backward compatibility', () => {
    it('should still support old start method with transport directly', async () => {
      const StdioServerTransport = (await import('@modelcontextprotocol/sdk/server/stdio.js')).StdioServerTransport;
      const transport = new StdioServerTransport();
      
      await server.start(transport);
      
      expect(mockMcpServer.connect).toHaveBeenCalledWith(transport);
    });

    it('should maintain existing functionality', () => {
      expect(server.getRegisteredTools()).toEqual([]);
      expect(server.getRegisteredResources()).toEqual([]);
      expect(server.getHealthStatus()).toHaveProperty('status', 'healthy');
      expect(server.serverInfo).toEqual({
        name: 'openweathermap-server',
        version: '1.0.0',
        description: 'MCP server for OpenWeatherMap API integration'
      });
    });
  });

  describe('transport lifecycle', () => {
    it('should support switching transports', async () => {
      const handler1 = new StdioTransportHandler();
      const handler2 = new StdioTransportHandler();
      
      await server.startWithTransport(handler1);
      expect(handler1.isRunning()).toBe(true);
      
      await server.stop();
      expect(handler1.isRunning()).toBe(false);
      
      await server.startWithTransport(handler2);
      expect(handler2.isRunning()).toBe(true);
    });
  });
});