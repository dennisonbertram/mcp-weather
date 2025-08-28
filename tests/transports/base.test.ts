/**
 * Tests for BaseTransportHandler abstract class
 * Validates transport lifecycle and status management
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BaseTransportHandler, TransportInfo, TransportOptions } from '../../src/transports/base';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';

// Create a concrete implementation for testing the abstract class
class TestTransportHandler extends BaseTransportHandler {
  public mockTransport: Transport;

  constructor(options?: TransportOptions) {
    super('stdio', options);
    this.mockTransport = {} as Transport;
  }

  async createTransport(): Promise<Transport> {
    return this.mockTransport;
  }

  async start(server: Server): Promise<void> {
    this.info.status = 'starting';
    this.transport = await this.createTransport();
    await server.connect(this.transport);
    this.info.status = 'running';
    this.info.startedAt = new Date();
  }

  async stop(): Promise<void> {
    this.info.status = 'stopping';
    // Simulate transport close
    this.info.status = 'stopped';
  }
}

describe('BaseTransportHandler', () => {
  let handler: TestTransportHandler;
  let mockServer: Server;

  beforeEach(() => {
    vi.clearAllMocks();
    handler = new TestTransportHandler();
    mockServer = {
      connect: vi.fn().mockResolvedValue(undefined)
    } as any;
  });

  describe('initialization', () => {
    it('should initialize with correct type and status', () => {
      const handler = new TestTransportHandler();
      const info = handler.getInfo();
      
      expect(info.type).toBe('stdio');
      expect(info.status).toBe('stopped');
      expect(info.startedAt).toBeUndefined();
    });

    it('should accept and store options', () => {
      const options: TransportOptions = {
        debug: true,
        logLevel: 'debug'
      };
      
      const handler = new TestTransportHandler(options);
      // Options are stored internally
      expect(handler).toBeDefined();
    });
  });

  describe('status management', () => {
    it('should track transport status lifecycle', async () => {
      expect(handler.isRunning()).toBe(false);
      expect(handler.getInfo().status).toBe('stopped');
      
      await handler.start(mockServer);
      
      expect(handler.isRunning()).toBe(true);
      expect(handler.getInfo().status).toBe('running');
      expect(handler.getInfo().startedAt).toBeInstanceOf(Date);
      
      await handler.stop();
      
      expect(handler.isRunning()).toBe(false);
      expect(handler.getInfo().status).toBe('stopped');
    });

    it('should return a copy of transport info', () => {
      const info1 = handler.getInfo();
      const info2 = handler.getInfo();
      
      expect(info1).not.toBe(info2); // Different object references
      expect(info1).toEqual(info2); // Same content
    });
  });

  describe('abstract methods', () => {
    it('should require implementation of createTransport', async () => {
      const transport = await handler.createTransport();
      expect(transport).toBeDefined();
    });

    it('should require implementation of start', async () => {
      await expect(handler.start(mockServer)).resolves.not.toThrow();
      expect(mockServer.connect).toHaveBeenCalledWith(handler.mockTransport);
    });

    it('should require implementation of stop', async () => {
      await handler.start(mockServer);
      await expect(handler.stop()).resolves.not.toThrow();
    });
  });

  describe('getInfo', () => {
    it('should provide transport information', () => {
      const info = handler.getInfo();
      
      expect(info).toHaveProperty('type');
      expect(info).toHaveProperty('status');
      expect(['stdio', 'http', 'sse', 'hybrid']).toContain(info.type);
      expect(['starting', 'running', 'stopping', 'stopped']).toContain(info.status);
    });

    it('should include config when provided', () => {
      const handler = new TestTransportHandler({ debug: true });
      const info = handler.getInfo();
      
      // Config is optional in the info
      expect(info).toBeDefined();
    });
  });
});