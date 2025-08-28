/**
 * Simplified HTTP transport handler for MCP server
 * Uses a single StreamableHTTPServerTransport instance for all sessions
 */

import { BaseTransportHandler, TransportOptions } from './base.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
// @ts-ignore - TypeScript may not resolve this correctly but it works at runtime
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';
import { createServer, Server as HttpServer } from 'http';
import { logger } from '../logger.js';
import { v4 as uuidv4 } from 'uuid';

export interface HttpTransportOptions extends TransportOptions {
  port?: number;
  host?: string;
  corsOrigins?: string[];
  enableCompression?: boolean;
  enableSecurity?: boolean;
  sessionTimeout?: number;
  maxSessions?: number;
}

export class HttpTransportHandler extends BaseTransportHandler {
  private app?: Application;
  private httpServer?: HttpServer;
  private streamableTransport?: StreamableHTTPServerTransport;
  private mcpServer?: Server;
  private options: HttpTransportOptions;

  constructor(options?: HttpTransportOptions) {
    super('http', options);
    this.options = {
      port: 3000,
      host: '0.0.0.0',
      corsOrigins: ['*'],
      enableCompression: true,
      enableSecurity: true,
      sessionTimeout: 3600000, // 1 hour
      maxSessions: 100,
      ...options
    };
  }

  async createTransport(): Promise<StreamableHTTPServerTransport> {
    // Create a single transport that manages all sessions internally
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => uuidv4(),
      enableDnsRebindingProtection: false, // Disable for local testing
    });
    return transport;
  }

  async start(server: Server): Promise<void> {
    this.info.status = 'starting';
    logger.info('Starting HTTP transport', this.options);
    
    try {
      this.mcpServer = server;
      this.streamableTransport = await this.createTransport();
      
      // Connect the transport to the MCP server
      await this.mcpServer.connect(this.streamableTransport);
      
      this.app = this.createExpressApp();
      this.setupRoutes();
      
      await this.startHttpServer();
      
      this.info.status = 'running';
      this.info.startedAt = new Date();
      this.info.config = {
        port: this.options.port,
        host: this.options.host,
      };
      
      logger.info('HTTP transport started successfully', {
        port: this.options.port,
        host: this.options.host
      });
    } catch (error) {
      this.info.status = 'stopped';
      logger.error('Failed to start HTTP transport', { error });
      throw error;
    }
  }

  private createExpressApp(): Application {
    const app = express();
    
    // Security middleware
    if (this.options.enableSecurity) {
      app.use(helmet({
        contentSecurityPolicy: false, // Allow SSE
        crossOriginEmbedderPolicy: false
      }));
    }
    
    // Compression
    if (this.options.enableCompression) {
      app.use(compression());
    }
    
    // CORS
    app.use(cors({
      origin: this.options.corsOrigins,
      credentials: true,
      exposedHeaders: ['mcp-session-id'],
      allowedHeaders: ['Content-Type', 'mcp-session-id', 'Authorization']
    }));
    
    // JSON parsing with raw body preservation for StreamableHTTPServerTransport
    app.use(express.json({ 
      limit: '10mb',
      verify: (req: any, res, buf) => {
        // Store raw body for the transport
        req.rawBody = buf.toString('utf8');
      }
    }));
    
    // Request logging
    app.use((req, res, next) => {
      logger.debug('HTTP request', {
        method: req.method,
        path: req.path,
        sessionId: req.headers['mcp-session-id']
      });
      next();
    });
    
    return app;
  }

  private setupRoutes(): void {
    if (!this.app) throw new Error('Express app not initialized');
    
    // Health check endpoint
    this.app.get('/health', this.handleHealthCheck.bind(this));
    
    // All MCP requests go through the single StreamableHTTPServerTransport
    // It handles session management internally
    this.app.all('/mcp', this.handleMcpRequest.bind(this));
    
    // Session info endpoint (for debugging)
    this.app.get('/sessions', this.handleSessionInfo.bind(this));
    
    // 404 handler
    this.app.use(this.handle404.bind(this));
    
    // Error handler
    this.app.use(this.handleError.bind(this));
  }

  private async handleMcpRequest(req: Request, res: Response): Promise<void> {
    if (!this.streamableTransport) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: 'Transport not initialized'
        },
        id: null
      });
      return;
    }

    try {
      // Let the StreamableHTTPServerTransport handle everything
      // It manages sessions, routing, and protocol internally
      await this.streamableTransport.handleRequest(req, res, req.body);
    } catch (error: any) {
      logger.error('Error handling MCP request', { error });
      res.status(500).json({
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: 'Internal server error',
          data: error.message
        },
        id: req.body?.id || null
      });
    }
  }

  private handleHealthCheck(req: Request, res: Response): void {
    res.json({
      status: 'healthy',
      transport: 'http',
      uptime: this.info.startedAt ? Date.now() - this.info.startedAt.getTime() : 0,
      config: {
        port: this.options.port,
        host: this.options.host,
        maxSessions: this.options.maxSessions
      }
    });
  }

  private handleSessionInfo(req: Request, res: Response): void {
    // Since StreamableHTTPServerTransport manages sessions internally,
    // we can't easily access them. This is just for debugging.
    res.json({
      message: 'Sessions are managed internally by StreamableHTTPServerTransport',
      config: {
        maxSessions: this.options.maxSessions,
        sessionTimeout: this.options.sessionTimeout
      }
    });
  }

  private handle404(req: Request, res: Response): void {
    res.status(404).json({
      error: 'Not found',
      message: `Cannot ${req.method} ${req.path}`,
      availableEndpoints: [
        'ALL /mcp - MCP endpoint (POST for requests, GET for SSE, DELETE for termination)',
        'GET /health - Health check',
        'GET /sessions - Session information (debug)'
      ]
    });
  }

  private handleError(err: any, req: Request, res: Response, next: any): void {
    logger.error('Express error handler', { error: err });
    res.status(500).json({
      error: 'Internal server error',
      message: err.message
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
    logger.info('Stopping HTTP transport');
    
    try {
      // Close the StreamableHTTPServerTransport
      if (this.streamableTransport) {
        await this.streamableTransport.close();
      }
      
      // Stop HTTP server
      if (this.httpServer) {
        await new Promise<void>((resolve) => {
          this.httpServer!.close(() => resolve());
        });
      }
      
      this.info.status = 'stopped';
      logger.info('HTTP transport stopped');
    } catch (error) {
      logger.error('Error stopping HTTP transport', { error });
      throw error;
    }
  }
}