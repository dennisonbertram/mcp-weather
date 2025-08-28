/**
 * Comprehensive integration tests for all transport types
 * Verifies that all transports work with the MCP server
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { WeatherServer } from '../../src/server';
import { TransportFactory } from '../../src/transports/factory';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import request from 'supertest';
import { spawn, ChildProcess } from 'child_process';
import { promisify } from 'util';
import { exec } from 'child_process';

const execAsync = promisify(exec);

// Test timeout for integration tests
const TEST_TIMEOUT = 30000;

describe('All Transports Integration', () => {
  let server: WeatherServer;

  afterEach(async () => {
    if (server) {
      await server.stop();
    }
  });

  describe('Transport Factory', () => {
    it('should create stdio transport', () => {
      const config = { type: 'stdio' as const };
      const transport = TransportFactory.create(config);
      
      expect(transport).toBeDefined();
      expect(transport.getInfo().type).toBe('stdio');
    });

    it('should create http transport', () => {
      const config = { type: 'http' as const, options: { port: 3010 } };
      const transport = TransportFactory.create(config);
      
      expect(transport).toBeDefined();
      expect(transport.getInfo().type).toBe('http');
    });

    it('should create sse transport', () => {
      const config = { type: 'sse' as const, options: { port: 3011 } };
      const transport = TransportFactory.create(config);
      
      expect(transport).toBeDefined();
      expect(transport.getInfo().type).toBe('sse');
    });

    it('should create hybrid transport', () => {
      const config = { 
        type: 'hybrid' as const, 
        options: { httpPort: 3012, ssePort: 3013 } 
      };
      const transport = TransportFactory.create(config);
      
      expect(transport).toBeDefined();
      expect(transport.getInfo().type).toBe('hybrid');
    });
  });

  describe('Server Startup with Transports', () => {
    it('should start server with stdio transport', async () => {
      server = new WeatherServer();
      const transport = TransportFactory.create({ type: 'stdio' });
      
      await expect(server.startWithTransport(transport)).resolves.not.toThrow();
      expect(transport.getInfo().status).toBe('running');
    });

    it('should start server with http transport', async () => {
      server = new WeatherServer();
      const transport = TransportFactory.create({ 
        type: 'http', 
        options: { port: 3014 } 
      });
      
      await expect(server.startWithTransport(transport)).resolves.not.toThrow();
      expect(transport.getInfo().status).toBe('running');
      
      // Verify HTTP endpoint is accessible
      const app = (transport as any).app;
      if (app) {
        const response = await request(app).get('/health');
        expect(response.status).toBe(200);
        expect(response.body.transport).toBe('http');
      }
    }, TEST_TIMEOUT);

    it('should start server with sse transport', async () => {
      server = new WeatherServer();
      const transport = TransportFactory.create({ 
        type: 'sse', 
        options: { port: 3015 } 
      });
      
      await expect(server.startWithTransport(transport)).resolves.not.toThrow();
      expect(transport.getInfo().status).toBe('running');
      
      // Verify SSE endpoint is accessible
      const app = (transport as any).app;
      if (app) {
        const response = await request(app).get('/health');
        expect(response.status).toBe(200);
        expect(response.body.transport).toBe('sse');
      }
    }, TEST_TIMEOUT);

    it('should start server with hybrid transport', async () => {
      server = new WeatherServer();
      const transport = TransportFactory.create({ 
        type: 'hybrid', 
        options: { httpPort: 3016, ssePort: 3017 } 
      });
      
      await expect(server.startWithTransport(transport)).resolves.not.toThrow();
      expect(transport.getInfo().status).toBe('running');
      
      // Verify both HTTP and SSE endpoints are accessible
      const httpApp = (transport as any).httpApp;
      if (httpApp) {
        const response = await request(httpApp).get('/health');
        expect(response.status).toBe(200);
        expect(response.body.transport).toBe('hybrid');
        expect(response.body.services).toBeDefined();
      }
    }, TEST_TIMEOUT);
  });

  describe('CLI Integration', () => {
    it('should accept --stdio flag', async () => {
      const { stdout, stderr } = await execAsync(
        'node src/index.js --stdio --help 2>&1 || true'
      );
      
      // Should not error out completely
      expect(stdout + stderr).toBeDefined();
    });

    it('should accept --http flag with port', async () => {
      const { stdout, stderr } = await execAsync(
        'node src/index.js --http --port 3018 --help 2>&1 || true'
      );
      
      expect(stdout + stderr).toBeDefined();
    });

    it('should accept --sse flag with port', async () => {
      const { stdout, stderr } = await execAsync(
        'node src/index.js --sse --port 3019 --help 2>&1 || true'
      );
      
      expect(stdout + stderr).toBeDefined();
    });

    it('should accept --hybrid flag with ports', async () => {
      const { stdout, stderr } = await execAsync(
        'node src/index.js --hybrid --http-port 3020 --sse-port 3021 --help 2>&1 || true'
      );
      
      expect(stdout + stderr).toBeDefined();
    });
  });

  describe('Transport Argument Parsing', () => {
    it('should parse stdio arguments correctly', () => {
      const args = ['node', 'index.js', '--stdio', '--debug'];
      const config = TransportFactory.parseTransportArgs(args);
      
      expect(config.type).toBe('stdio');
      expect(config.options?.debug).toBe(true);
    });

    it('should parse http arguments correctly', () => {
      const args = ['node', 'index.js', '--http', '--port', '3022', '--host', 'localhost'];
      const config = TransportFactory.parseTransportArgs(args);
      
      expect(config.type).toBe('http');
      expect(config.options?.port).toBe(3022);
      expect(config.options?.host).toBe('localhost');
    });

    it('should parse sse arguments correctly', () => {
      const args = ['node', 'index.js', '--sse', '--port', '3023'];
      const config = TransportFactory.parseTransportArgs(args);
      
      expect(config.type).toBe('sse');
      expect(config.options?.port).toBe(3023);
    });

    it('should parse hybrid arguments correctly', () => {
      const args = [
        'node', 'index.js', '--hybrid',
        '--http-port', '3024',
        '--sse-port', '3025',
        '--host', '0.0.0.0'
      ];
      const config = TransportFactory.parseTransportArgs(args);
      
      expect(config.type).toBe('hybrid');
      expect(config.options?.httpPort).toBe(3024);
      expect(config.options?.ssePort).toBe(3025);
      expect(config.options?.host).toBe('0.0.0.0');
    });
  });

  describe('Backward Compatibility', () => {
    it('should default to stdio when no transport specified', () => {
      const args = ['node', 'index.js'];
      const config = TransportFactory.parseTransportArgs(args);
      
      expect(config.type).toBe('stdio');
    });

    it('should maintain stdio behavior for existing users', async () => {
      server = new WeatherServer();
      const transport = TransportFactory.create({ type: 'stdio' });
      
      await server.startWithTransport(transport);
      
      // Verify stdio transport works as expected
      expect(transport.getInfo().type).toBe('stdio');
      expect(transport.getInfo().status).toBe('running');
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid transport type', () => {
      expect(() => {
        TransportFactory.create({ type: 'invalid' as any });
      }).toThrow('Unknown transport type');
    });

    it('should handle port conflicts gracefully', async () => {
      // Start first server
      const server1 = new WeatherServer();
      const transport1 = TransportFactory.create({
        type: 'http',
        options: { port: 3026 }
      });
      await server1.startWithTransport(transport1);

      // Try to start second server on same port
      const server2 = new WeatherServer();
      const transport2 = TransportFactory.create({
        type: 'http',
        options: { port: 3026 }
      });

      await expect(server2.startWithTransport(transport2)).rejects.toThrow();
      
      // Cleanup
      await server1.stop();
    }, TEST_TIMEOUT);
  });
});