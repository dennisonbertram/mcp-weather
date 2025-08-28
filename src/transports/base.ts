/**
 * Abstract base class for transport handlers
 * Provides common functionality and interface for all transport types
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';

export interface TransportInfo {
  type: 'stdio' | 'http' | 'sse' | 'hybrid';
  status: 'starting' | 'running' | 'stopping' | 'stopped';
  startedAt?: Date;
  config?: Record<string, any>;
}

export interface TransportOptions {
  // Common options for all transports
  debug?: boolean;
  logLevel?: string;
}

export abstract class BaseTransportHandler {
  protected info: TransportInfo;
  protected options: TransportOptions;
  protected transport?: Transport;

  constructor(type: TransportInfo['type'], options?: TransportOptions) {
    this.info = { type, status: 'stopped' };
    this.options = options || {};
  }

  // Abstract methods that must be implemented
  abstract createTransport(): Promise<Transport>;
  abstract start(server: Server): Promise<void>;
  abstract stop(): Promise<void>;
  
  // Common methods
  getInfo(): TransportInfo {
    return { ...this.info };
  }
  
  isRunning(): boolean {
    return this.info.status === 'running';
  }
}