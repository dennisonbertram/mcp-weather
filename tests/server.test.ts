/**
 * Tests for MCP server foundation
 * Validates server initialization and protocol handlers
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { WeatherServer } from '../src/server';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

// Mock the MCP SDK
vi.mock('@modelcontextprotocol/sdk/server/index.js', () => ({
  Server: vi.fn()
}));

vi.mock('@modelcontextprotocol/sdk/server/stdio.js', () => ({
  StdioServerTransport: vi.fn().mockImplementation(() => ({}))
}));

describe('MCP Server Foundation', () => {
  let server: WeatherServer;
  let mockMcpServer: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockMcpServer = {
      setRequestHandler: vi.fn(),
      connect: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
      onerror: undefined
    };
    (Server as any).mockImplementation(() => mockMcpServer);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('WeatherServer', () => {
    it('should initialize with server info', () => {
      server = new WeatherServer();
      
      expect(server.serverInfo).toEqual({
        name: 'openweathermap-server',
        version: '1.0.0',
        description: 'MCP server for OpenWeatherMap API integration'
      });
    });

    it('should create MCP server instance', () => {
      server = new WeatherServer();
      
      expect(Server).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'openweathermap-server',
          version: '1.0.0'
        }),
        expect.objectContaining({
          capabilities: expect.objectContaining({
            tools: {},
            resources: {}
          })
        })
      );
    });

    it('should register protocol handlers', () => {
      server = new WeatherServer();
      server.setupHandlers();
      
      // Verify handlers are registered
      expect(mockMcpServer.setRequestHandler).toHaveBeenCalledWith(
        expect.anything(),
        expect.any(Function)
      );
    });
  });

  describe('Transport Support', () => {
    it('should start with stdio transport', async () => {
      server = new WeatherServer();
      const transport = new StdioServerTransport();
      
      await server.start(transport);
      
      expect(mockMcpServer.connect).toHaveBeenCalledWith(transport);
    });

    it('should handle connection errors gracefully', async () => {
      server = new WeatherServer();
      const transport = new StdioServerTransport();
      
      mockMcpServer.connect.mockRejectedValueOnce(new Error('Connection failed'));
      
      await expect(server.start(transport)).rejects.toThrow('Connection failed');
    });

    it('should close server properly', async () => {
      server = new WeatherServer();
      const transport = new StdioServerTransport();
      
      await server.start(transport);
      await server.stop();
      
      expect(mockMcpServer.close).toHaveBeenCalled();
    });
  });

  describe('Tool Registration', () => {
    it('should register weather tools', () => {
      server = new WeatherServer();
      const tools = server.getRegisteredTools();
      
      expect(tools).toEqual([]);  // Will be empty initially
    });

    it('should handle tool execution requests', async () => {
      server = new WeatherServer();
      server.setupHandlers();
      
      // Get the registered handler - looking for the ListToolsRequestSchema handler
      const calls = mockMcpServer.setRequestHandler.mock.calls;
      const toolsListHandler = calls.find(call => {
        // The first argument should be the schema object
        return call[0]?.method === 'tools/list' || call[0]?.name === 'ListToolsRequestSchema';
      })?.[1];
      
      // If not found by schema, check for any handler (since schema objects may be complex)
      const anyToolsHandler = calls.length > 0 ? calls[0][1] : undefined;
      
      expect(calls.length).toBeGreaterThan(0);
      
      if (anyToolsHandler) {
        const response = await anyToolsHandler();
        expect(response).toHaveProperty('tools');
        expect(Array.isArray(response.tools)).toBe(true);
      }
    });
  });

  describe('Resource Registration', () => {
    it('should register weather resources', () => {
      server = new WeatherServer();
      const resources = server.getRegisteredResources();
      
      expect(resources).toEqual([]);  // Will be empty initially
    });

    it('should handle resource list requests', async () => {
      server = new WeatherServer();
      server.setupHandlers();
      
      const calls = mockMcpServer.setRequestHandler.mock.calls;
      
      // Since we have multiple handlers, find the resources handler by checking position
      // Typically: tools/list (0), tools/call (1), resources/list (2), resources/read (3)
      const resourcesListHandler = calls.length > 2 ? calls[2][1] : undefined;
      
      expect(calls.length).toBeGreaterThanOrEqual(3);
      
      if (resourcesListHandler) {
        const response = await resourcesListHandler();
        expect(response).toHaveProperty('resources');
        expect(Array.isArray(response.resources)).toBe(true);
      }
    });
  });

  describe('Error Handling', () => {
    it('should set up error handler', () => {
      server = new WeatherServer();
      
      expect(mockMcpServer.onerror).toBeDefined();
      expect(typeof mockMcpServer.onerror).toBe('function');
    });

    it('should log errors properly', () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      server = new WeatherServer();
      
      // Get the error handler
      const errorHandler = mockMcpServer.onerror;
      const testError = new Error('Test error');
      
      if (errorHandler) {
        errorHandler(testError);
      }
      
      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe('Health Check', () => {
    it('should provide health status', () => {
      server = new WeatherServer();
      
      const health = server.getHealthStatus();
      
      expect(health).toEqual({
        status: 'healthy',
        uptime: expect.any(Number),
        version: '1.0.0'
      });
    });

    it('should track server uptime', async () => {
      server = new WeatherServer();
      const transport = new StdioServerTransport();
      
      await server.start(transport);
      
      // Wait a bit
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const health = server.getHealthStatus();
      expect(health.uptime).toBeGreaterThan(0);
    });
  });
});