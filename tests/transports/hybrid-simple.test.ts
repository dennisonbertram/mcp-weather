/**
 * Simple tests for HybridTransportHandler
 * Validates basic hybrid transport creation
 */

import { describe, it, expect, vi } from 'vitest';
import { HybridTransportHandler } from '../../src/transports/hybrid';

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

describe('HybridTransportHandler Basic', () => {
  it('should create handler with hybrid type', () => {
    const transport = new HybridTransportHandler({
      httpPort: 3002,
      ssePort: 3003,
      host: '127.0.0.1'
    });
    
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