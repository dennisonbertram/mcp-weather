/**
 * Tests for TransportFactory
 * Validates transport creation and configuration parsing
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TransportFactory, TransportType, TransportConfig } from '../../src/transports/factory';
import { StdioTransportHandler } from '../../src/transports/stdio';
import { HttpTransportHandler } from '../../src/transports/http';
import { SseTransportHandler } from '../../src/transports/sse';
import { HybridTransportHandler } from '../../src/transports/hybrid';

// Mock the transport handlers
vi.mock('../../src/transports/stdio', () => ({
  StdioTransportHandler: vi.fn().mockImplementation((options) => ({
    type: 'stdio',
    options,
    getInfo: () => ({ type: 'stdio', status: 'stopped' })
  }))
}));

vi.mock('../../src/transports/http', () => ({
  HttpTransportHandler: vi.fn().mockImplementation((options) => ({
    type: 'http',
    options,
    getInfo: () => ({ type: 'http', status: 'stopped' })
  }))
}));

vi.mock('../../src/transports/sse', () => ({
  SseTransportHandler: vi.fn().mockImplementation((options) => ({
    type: 'sse',
    options,
    getInfo: () => ({ type: 'sse', status: 'stopped' })
  }))
}));

vi.mock('../../src/transports/hybrid', () => ({
  HybridTransportHandler: vi.fn().mockImplementation((options) => ({
    type: 'hybrid',
    options,
    getInfo: () => ({ type: 'hybrid', status: 'stopped' })
  }))
}));

describe('TransportFactory', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('create', () => {
    it('should create StdioTransportHandler for stdio type', () => {
      const config: TransportConfig = { type: 'stdio' };
      const handler = TransportFactory.create(config);
      
      expect(StdioTransportHandler).toHaveBeenCalledWith(undefined);
      expect(handler).toBeDefined();
      expect(handler.getInfo().type).toBe('stdio');
    });

    it('should pass options to StdioTransportHandler', () => {
      const config: TransportConfig = { 
        type: 'stdio',
        options: { debug: true, logLevel: 'debug' }
      };
      const handler = TransportFactory.create(config);
      
      expect(StdioTransportHandler).toHaveBeenCalledWith({ 
        debug: true, 
        logLevel: 'debug' 
      });
      expect(handler).toBeDefined();
    });

    it('should create HttpTransportHandler for http type', () => {
      const config: TransportConfig = { type: 'http' };
      const handler = TransportFactory.create(config);
      
      expect(HttpTransportHandler).toHaveBeenCalledWith(undefined);
      expect(handler).toBeDefined();
      expect(handler.getInfo().type).toBe('http');
    });

    it('should pass options to HttpTransportHandler', () => {
      const config: TransportConfig = { 
        type: 'http',
        options: { port: 3000, host: 'localhost' }
      };
      const handler = TransportFactory.create(config);
      
      expect(HttpTransportHandler).toHaveBeenCalledWith({ 
        port: 3000, 
        host: 'localhost' 
      });
      expect(handler).toBeDefined();
    });

    it('should create SseTransportHandler for sse type', () => {
      const config: TransportConfig = { type: 'sse' };
      const handler = TransportFactory.create(config);
      
      expect(SseTransportHandler).toHaveBeenCalledWith(undefined);
      expect(handler).toBeDefined();
      expect(handler.getInfo().type).toBe('sse');
    });

    it('should pass options to SseTransportHandler', () => {
      const config: TransportConfig = { 
        type: 'sse',
        options: { port: 3001, endpoint: '/sse' }
      };
      const handler = TransportFactory.create(config);
      
      expect(SseTransportHandler).toHaveBeenCalledWith({ 
        port: 3001, 
        endpoint: '/sse' 
      });
      expect(handler).toBeDefined();
    });

    it('should create HybridTransportHandler for hybrid type', () => {
      const config: TransportConfig = { type: 'hybrid' };
      const handler = TransportFactory.create(config);
      
      expect(HybridTransportHandler).toHaveBeenCalledWith(undefined);
      expect(handler).toBeDefined();
      expect(handler.getInfo().type).toBe('hybrid');
    });
    
    it('should pass options to HybridTransportHandler', () => {
      const config: TransportConfig = { 
        type: 'hybrid',
        options: { httpPort: 3002, ssePort: 3003 }
      };
      const handler = TransportFactory.create(config);
      
      expect(HybridTransportHandler).toHaveBeenCalledWith({ 
        httpPort: 3002, 
        ssePort: 3003 
      });
      expect(handler).toBeDefined();
    });

    it('should throw error for unknown transport type', () => {
      const config = { type: 'unknown' } as any;
      
      expect(() => TransportFactory.create(config)).toThrow(
        'Unknown transport type: unknown'
      );
    });
  });

  describe('detectFromArgs', () => {
    it('should detect stdio transport from --stdio flag', () => {
      const args = ['node', 'index.js', '--stdio'];
      const type = TransportFactory.detectFromArgs(args);
      
      expect(type).toBe('stdio');
    });

    it('should detect http transport from --http flag', () => {
      const args = ['node', 'index.js', '--http'];
      const type = TransportFactory.detectFromArgs(args);
      
      expect(type).toBe('http');
    });

    it('should detect sse transport from --sse flag', () => {
      const args = ['node', 'index.js', '--sse'];
      const type = TransportFactory.detectFromArgs(args);
      
      expect(type).toBe('sse');
    });

    it('should detect hybrid transport from --hybrid flag', () => {
      const args = ['node', 'index.js', '--hybrid'];
      const type = TransportFactory.detectFromArgs(args);
      
      expect(type).toBe('hybrid');
    });

    it('should default to stdio when no transport flag is provided', () => {
      const args = ['node', 'index.js'];
      const type = TransportFactory.detectFromArgs(args);
      
      expect(type).toBe('stdio');
    });

    it('should default to stdio when other flags are present', () => {
      const args = ['node', 'index.js', '--debug', '--port', '3000'];
      const type = TransportFactory.detectFromArgs(args);
      
      expect(type).toBe('stdio');
    });

    it('should prioritize first transport flag when multiple are provided', () => {
      const args = ['node', 'index.js', '--http', '--stdio'];
      const type = TransportFactory.detectFromArgs(args);
      
      expect(type).toBe('http');
    });
  });

  describe('parseTransportArgs', () => {
    it('should parse transport type and options', () => {
      const args = ['node', 'index.js', '--http', '--port', '3000', '--debug'];
      const config = TransportFactory.parseTransportArgs(args);
      
      expect(config).toEqual({
        type: 'http',
        options: {
          port: 3000,
          debug: true
        }
      });
    });

    it('should parse port option', () => {
      const args = ['node', 'index.js', '--port', '8080'];
      const config = TransportFactory.parseTransportArgs(args);
      
      expect(config.options?.port).toBe(8080);
    });

    it('should parse host option', () => {
      const args = ['node', 'index.js', '--host', 'localhost'];
      const config = TransportFactory.parseTransportArgs(args);
      
      expect(config.options?.host).toBe('localhost');
    });

    it('should parse debug option', () => {
      const args = ['node', 'index.js', '--debug'];
      const config = TransportFactory.parseTransportArgs(args);
      
      expect(config.options?.debug).toBe(true);
    });

    it('should handle missing port value', () => {
      const args = ['node', 'index.js', '--port'];
      const config = TransportFactory.parseTransportArgs(args);
      
      expect(config.options?.port).toBeUndefined();
    });

    it('should handle missing host value', () => {
      const args = ['node', 'index.js', '--host'];
      const config = TransportFactory.parseTransportArgs(args);
      
      expect(config.options?.host).toBeUndefined();
    });

    it('should return empty options when no options are provided', () => {
      const args = ['node', 'index.js'];
      const config = TransportFactory.parseTransportArgs(args);
      
      expect(config).toEqual({
        type: 'stdio',
        options: {}
      });
    });

    it('should handle complex argument combinations', () => {
      const args = [
        'node', 'index.js',
        '--sse',
        '--host', '0.0.0.0',
        '--port', '4000',
        '--debug',
        'extra-arg'
      ];
      const config = TransportFactory.parseTransportArgs(args);
      
      expect(config).toEqual({
        type: 'sse',
        options: {
          host: '0.0.0.0',
          port: 4000,
          debug: true
        }
      });
    });
  });
});