/**
 * TransportFactory for creating transport handlers
 * Manages transport instantiation and configuration parsing
 */

import { BaseTransportHandler } from './base.js';
import { StdioTransportHandler } from './stdio.js';
import { SseTransportHandler } from './sse.js';
import { HttpTransportHandler } from './http.js';
import { HybridTransportHandler } from './hybrid.js';

export type TransportType = 'stdio' | 'http' | 'sse' | 'hybrid';

export interface TransportConfig {
  type: TransportType;
  options?: Record<string, any>;
}

export class TransportFactory {
  static create(config: TransportConfig): BaseTransportHandler {
    switch (config.type) {
      case 'stdio':
        return new StdioTransportHandler(config.options);
      
      case 'http':
        return new HttpTransportHandler(config.options);
      
      case 'sse':
        return new SseTransportHandler(config.options);
      
      case 'hybrid':
        return new HybridTransportHandler(config.options);
      
      default:
        throw new Error(`Unknown transport type: ${config.type}`);
    }
  }

  static detectFromArgs(args: string[]): TransportType {
    // Parse command-line arguments for transport type
    if (args.includes('--http')) return 'http';
    if (args.includes('--sse')) return 'sse';
    if (args.includes('--hybrid')) return 'hybrid';
    if (args.includes('--stdio')) return 'stdio';
    
    // Default to stdio for backward compatibility
    return 'stdio';
  }

  static parseTransportArgs(args: string[]): TransportConfig {
    const type = this.detectFromArgs(args);
    const options: Record<string, any> = {};
    
    // Parse transport-specific options
    const portIndex = args.indexOf('--port');
    if (portIndex !== -1) {
      const portValue = args[portIndex + 1];
      if (portValue) {
        const parsedPort = parseInt(portValue, 10);
        if (!isNaN(parsedPort)) {
          options.port = parsedPort;
        }
      }
    }
    
    // Parse HTTP port for hybrid mode
    const httpPortIndex = args.indexOf('--http-port');
    if (httpPortIndex !== -1) {
      const portValue = args[httpPortIndex + 1];
      if (portValue) {
        const parsedPort = parseInt(portValue, 10);
        if (!isNaN(parsedPort)) {
          options.httpPort = parsedPort;
        }
      }
    }
    
    // Parse SSE port for hybrid mode  
    const ssePortIndex = args.indexOf('--sse-port');
    if (ssePortIndex !== -1) {
      const portValue = args[ssePortIndex + 1];
      if (portValue) {
        const parsedPort = parseInt(portValue, 10);
        if (!isNaN(parsedPort)) {
          options.ssePort = parsedPort;
        }
      }
    }
    
    const hostIndex = args.indexOf('--host');
    if (hostIndex !== -1 && args[hostIndex + 1]) {
      options.host = args[hostIndex + 1];
    }
    
    if (args.includes('--debug')) {
      options.debug = true;
    }
    
    return { type, options };
  }
}