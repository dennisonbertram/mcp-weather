/**
 * SSE Transport Handler for MCP Server
 * Provides Server-Sent Events transport with legacy protocol support
 */

import { BaseTransportHandler, TransportOptions } from './base.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import { createServer, Server as HttpServer } from 'http';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../logger.js';

export interface SseTransportOptions extends TransportOptions {
  port?: number;
  host?: string;
  corsOrigins?: string[];
  endpoint?: string;
}

export class SseTransportHandler extends BaseTransportHandler {
  private app?: Application;
  private httpServer?: HttpServer;
  private mcpServer?: Server;
  protected options: SseTransportOptions;

  constructor(options?: SseTransportOptions) {
    super('sse', options);
    this.options = {
      port: 3001,
      host: '0.0.0.0',
      corsOrigins: ['*'],
      endpoint: '/sse',
      ...options
    };
  }

  async createTransport(): Promise<any> {
    // SSE transport is created per connection
    throw new Error('SSE transport requires response object - use createSseTransport');
  }

  async start(server: Server): Promise<void> {
    this.info.status = 'starting';
    logger.info('Starting SSE transport', this.options);
    
    try {
      this.mcpServer = server;
      this.app = this.createExpressApp();
      this.setupRoutes();
      
      await this.startHttpServer();
      
      this.info.status = 'running';
      this.info.startedAt = new Date();
      this.info.config = {
        port: this.options.port,
        host: this.options.host,
        endpoint: this.options.endpoint
      };
      
      logger.info('SSE transport started successfully', {
        port: this.options.port,
        host: this.options.host,
        endpoint: this.options.endpoint
      });
    } catch (error) {
      this.info.status = 'stopped';
      logger.error('Failed to start SSE transport', { error });
      throw error;
    }
  }

  private createExpressApp(): Application {
    const app = express();
    
    // CORS for SSE
    app.use(cors({
      origin: this.options.corsOrigins,
      credentials: true
    }));
    
    // JSON parsing for message endpoint
    app.use(express.json({ limit: '10mb' }));
    
    return app;
  }

  private setupRoutes(): void {
    if (!this.app) throw new Error('Express app not initialized');
    
    // Health check endpoint
    this.app.get('/health', (_req: Request, res: Response) => {
      res.json({
        status: 'healthy',
        transport: 'sse',
        connections: 0,
        uptime: this.info.startedAt ? Date.now() - this.info.startedAt.getTime() : 0,
        config: {
          port: this.options.port,
          host: this.options.host,
          endpoint: this.options.endpoint
        }
      });
    });
    
    // SSE connection endpoint
    this.app.get(this.options.endpoint!, (req: Request, res: Response) => {
      // Generate unique connection ID
      const connectionId = uuidv4();
      
      // Set up SSE headers with connection ID included
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no', // Disable Nginx buffering
        'Access-Control-Allow-Origin': '*',
        'X-Connection-Id': connectionId
      });
      
      // Send initial connection message with ID
      res.write(`data: {"type":"connection","id":"${connectionId}"}\n\n`);
      
      // Keep connection alive with periodic pings
      const interval = setInterval(() => {
        res.write(':ping\n\n');
      }, 30000);
      
      // Handle client disconnect
      req.on('close', () => {
        clearInterval(interval);
        logger.info('SSE client disconnected', { connectionId });
      });
      
      logger.info('SSE connection established', { connectionId });
    });
  }

  private async startHttpServer(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.httpServer = createServer(this.app!);
      
      this.httpServer.listen(this.options.port, this.options.host!, () => {
        resolve();
      });
      
      this.httpServer.on('error', reject);
    });
  }

  async stop(): Promise<void> {
    this.info.status = 'stopping';
    logger.info('Stopping SSE transport');
    
    try {
      // Stop HTTP server
      if (this.httpServer) {
        await new Promise<void>((resolve) => {
          this.httpServer!.close(() => resolve());
        });
      }
      
      this.info.status = 'stopped';
      logger.info('SSE transport stopped');
    } catch (error) {
      logger.error('Error stopping SSE transport', { error });
      throw error;
    }
  }
}
