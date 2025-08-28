/**
 * Tests for StdioTransportHandler
 * Validates stdio transport implementation
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { StdioTransportHandler } from '../../src/transports/stdio';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import * as logger from '../../src/logger';

// Mock the MCP SDK and logger
vi.mock('@modelcontextprotocol/sdk/server/stdio.js', () => ({
  StdioServerTransport: vi.fn().mockImplementation(() => ({
    close: vi.fn().mockResolvedValue(undefined)
  }))
}));

vi.mock('../../src/logger', () => ({
  logger: {
    info: vi.fn(),
    error: vi.fn(),
    debug: vi.fn()
  }
}));

describe('StdioTransportHandler', () => {
  let handler: StdioTransportHandler;
  let mockServer: Server;
  let mockStdioTransport: any;

  beforeEach(() => {
    vi.clearAllMocks();
    handler = new StdioTransportHandler();
    mockServer = {
      connect: vi.fn().mockResolvedValue(undefined)
    } as any;
    
    mockStdioTransport = {
      close: vi.fn().mockResolvedValue(undefined)
    };
    (StdioServerTransport as any).mockImplementation(() => mockStdioTransport);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('initialization', () => {
    it('should initialize with stdio type', () => {
      const handler = new StdioTransportHandler();
      const info = handler.getInfo();
      
      expect(info.type).toBe('stdio');
      expect(info.status).toBe('stopped');
    });

    it('should accept options', () => {
      const handler = new StdioTransportHandler({ debug: true, logLevel: 'debug' });
      const info = handler.getInfo();
      
      expect(info.type).toBe('stdio');
    });
  });

  describe('createTransport', () => {
    it('should create a StdioServerTransport instance', async () => {
      const transport = await handler.createTransport();
      
      expect(StdioServerTransport).toHaveBeenCalledTimes(1);
      expect(transport).toBeDefined();
      expect(transport).toBe(mockStdioTransport);
    });
  });

  describe('start', () => {
    it('should start the transport and connect to server', async () => {
      await handler.start(mockServer);
      
      expect(handler.getInfo().status).toBe('running');
      expect(handler.getInfo().startedAt).toBeInstanceOf(Date);
      expect(StdioServerTransport).toHaveBeenCalled();
      expect(mockServer.connect).toHaveBeenCalledWith(mockStdioTransport);
      expect(logger.logger.info).toHaveBeenCalledWith('Starting stdio transport');
      expect(logger.logger.info).toHaveBeenCalledWith('Stdio transport started successfully');
    });

    it('should handle start errors gracefully', async () => {
      const error = new Error('Connection failed');
      mockServer.connect = vi.fn().mockRejectedValue(error);
      
      await expect(handler.start(mockServer)).rejects.toThrow('Connection failed');
      expect(handler.getInfo().status).toBe('stopped');
      expect(logger.logger.error).toHaveBeenCalledWith('Failed to start stdio transport', { error });
    });

    it('should transition through starting status', async () => {
      let statusDuringConnect: string | undefined;
      
      mockServer.connect = vi.fn().mockImplementation(async () => {
        statusDuringConnect = handler.getInfo().status;
      });
      
      await handler.start(mockServer);
      
      expect(statusDuringConnect).toBe('starting');
      expect(handler.getInfo().status).toBe('running');
    });
  });

  describe('stop', () => {
    it('should stop the transport', async () => {
      await handler.start(mockServer);
      await handler.stop();
      
      expect(handler.getInfo().status).toBe('stopped');
      expect(mockStdioTransport.close).toHaveBeenCalled();
      expect(logger.logger.info).toHaveBeenCalledWith('Stopping stdio transport');
      expect(logger.logger.info).toHaveBeenCalledWith('Stdio transport stopped');
    });

    it('should handle stop when transport is not initialized', async () => {
      // Don't start the handler first
      await handler.stop();
      
      expect(handler.getInfo().status).toBe('stopped');
      expect(logger.logger.info).toHaveBeenCalledWith('Stopping stdio transport');
    });

    it('should handle stop errors gracefully', async () => {
      const error = new Error('Close failed');
      mockStdioTransport.close = vi.fn().mockRejectedValue(error);
      
      await handler.start(mockServer);
      
      await expect(handler.stop()).rejects.toThrow('Close failed');
      expect(logger.logger.error).toHaveBeenCalledWith('Error stopping stdio transport', { error });
    });

    it('should transition through stopping status', async () => {
      await handler.start(mockServer);
      
      let statusDuringClose: string | undefined;
      mockStdioTransport.close = vi.fn().mockImplementation(async () => {
        statusDuringClose = handler.getInfo().status;
      });
      
      await handler.stop();
      
      expect(statusDuringClose).toBe('stopping');
      expect(handler.getInfo().status).toBe('stopped');
    });
  });

  describe('lifecycle', () => {
    it('should support multiple start/stop cycles', async () => {
      // First cycle
      await handler.start(mockServer);
      expect(handler.isRunning()).toBe(true);
      await handler.stop();
      expect(handler.isRunning()).toBe(false);
      
      // Second cycle
      await handler.start(mockServer);
      expect(handler.isRunning()).toBe(true);
      await handler.stop();
      expect(handler.isRunning()).toBe(false);
      
      expect(StdioServerTransport).toHaveBeenCalledTimes(2);
      expect(mockServer.connect).toHaveBeenCalledTimes(2);
    });
  });
});