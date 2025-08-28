/**
 * StdioTransportHandler implementation
 * Manages stdio-based transport for MCP server communication
 */

import { BaseTransportHandler, TransportOptions } from './base.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { logger } from '../logger.js';

export class StdioTransportHandler extends BaseTransportHandler {
  constructor(options?: TransportOptions) {
    super('stdio', options);
  }

  async createTransport(): Promise<StdioServerTransport> {
    return new StdioServerTransport();
  }

  async start(server: Server): Promise<void> {
    this.info.status = 'starting';
    logger.info('Starting stdio transport');
    
    try {
      this.transport = await this.createTransport();
      await server.connect(this.transport);
      
      this.info.status = 'running';
      this.info.startedAt = new Date();
      logger.info('Stdio transport started successfully');
    } catch (error) {
      this.info.status = 'stopped';
      logger.error('Failed to start stdio transport', { error });
      throw error;
    }
  }

  async stop(): Promise<void> {
    this.info.status = 'stopping';
    logger.info('Stopping stdio transport');
    
    try {
      if (this.transport && typeof (this.transport as any).close === 'function') {
        await (this.transport as any).close();
      }
      this.info.status = 'stopped';
      logger.info('Stdio transport stopped');
    } catch (error) {
      logger.error('Error stopping stdio transport', { error });
      throw error;
    }
  }
}