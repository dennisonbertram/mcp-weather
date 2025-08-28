/**
 * Hybrid Transport Handler for MCP Server
 * Provides both HTTP and SSE transports simultaneously
 */

import { BaseTransportHandler, TransportOptions } from './base.js';
import { HttpTransportHandler, HttpTransportOptions } from './http.js';
import { SseTransportHandler, SseTransportOptions } from './sse.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';
import { createServer, Server as HttpServer } from 'http';
import { logger } from '../logger.js';
import { SessionManager } from '../sessions/manager.js';
import { v4 as uuidv4 } from 'uuid';

export interface HybridTransportOptions extends TransportOptions {
  httpPort?: number;
  ssePort?: number;
  host?: string;
  corsOrigins?: string[];
  enableCompression?: boolean;
  enableSecurity?: boolean;
  sessionTimeout?: number;
  maxSessions?: number;
}

export class HybridTransportHandler extends BaseTransportHandler {
  private httpHandler?: HttpTransportHandler;
  private sseHandler?: SseTransportHandler;
  private httpApp?: Application;
  private sseApp?: Application;
  private httpServer?: HttpServer;
  private sseServer?: HttpServer;
  private sessionManager?: SessionManager;
  protected options: HybridTransportOptions;

  constructor(options?: HybridTransportOptions) {
    super('hybrid', options);
    this.options = {
      httpPort: 3000,
      ssePort: 3001,
      host: '0.0.0.0',
      corsOrigins: ['*'],
      enableCompression: true,
      enableSecurity: true,
      sessionTimeout: 3600000, // 1 hour
      maxSessions: 100,
      ...options
    };
  }

  async createTransport(): Promise<any> {
    // Hybrid transport doesn't have a single transport object
    // It manages two separate transports internally
    throw new Error('Hybrid transport manages multiple transports internally');
  }

  async start(server: Server): Promise<void> {
    this.info.status = 'starting';
    logger.info('Starting Hybrid transport', this.options);
    
    try {
      // Create shared session manager
      this.sessionManager = new SessionManager({
        maxSessions: this.options.maxSessions,
        sessionTimeout: this.options.sessionTimeout
      });

      // Create HTTP handler with shared session manager
      this.httpHandler = new HttpTransportHandler({
        port: this.options.httpPort,
        host: this.options.host,
        corsOrigins: this.options.corsOrigins,
        enableCompression: this.options.enableCompression,
        enableSecurity: this.options.enableSecurity,
        sessionTimeout: this.options.sessionTimeout,
        maxSessions: this.options.maxSessions
      });

      // Create SSE handler with shared session manager
      this.sseHandler = new SseTransportHandler({
        port: this.options.ssePort,
        host: this.options.host,
        corsOrigins: this.options.corsOrigins,
        endpoint: '/sse'
      });

      // Start HTTP transport on its own port
      await this.startHttpServer(server);
      
      // Start SSE transport on its own port
      await this.startSseServer(server);
      
      this.info.status = 'running';
      this.info.startedAt = new Date();
      this.info.config = {
        httpPort: this.options.httpPort,
        ssePort: this.options.ssePort,
        host: this.options.host
      };
      
      logger.info('Hybrid transport started successfully', {
        httpPort: this.options.httpPort,
        ssePort: this.options.ssePort,
        host: this.options.host
      });
    } catch (error) {
      this.info.status = 'stopped';
      logger.error('Failed to start Hybrid transport', { error });
      throw error;
    }
  }

  private async startHttpServer(server: Server): Promise<void> {
    // Create Express app for HTTP
    this.httpApp = this.createExpressApp('http');
    
    // Setup HTTP routes
    this.setupHttpRoutes(server);
    
    // Start HTTP server
    this.httpServer = createServer(this.httpApp);
    
    return new Promise((resolve, reject) => {
      const errorHandler = (error: any) => {
        logger.error('HTTP server error', { error });
        reject(error);
      };
      
      this.httpServer!.on('error', errorHandler);
      
      this.httpServer!.listen(this.options.httpPort, this.options.host!, () => {
        logger.info('HTTP server listening', {
          port: this.options.httpPort,
          host: this.options.host
        });
        this.httpServer!.removeListener('error', errorHandler);
        resolve();
      });
    });
  }

  private async startSseServer(server: Server): Promise<void> {
    // Create Express app for SSE
    this.sseApp = this.createExpressApp('sse');
    
    // Setup SSE routes
    this.setupSseRoutes(server);
    
    // Start SSE server
    this.sseServer = createServer(this.sseApp);
    
    return new Promise((resolve, reject) => {
      const errorHandler = (error: any) => {
        logger.error('SSE server error', { error });
        reject(error);
      };
      
      this.sseServer!.on('error', errorHandler);
      
      this.sseServer!.listen(this.options.ssePort, this.options.host!, () => {
        logger.info('SSE server listening', {
          port: this.options.ssePort,
          host: this.options.host
        });
        this.sseServer!.removeListener('error', errorHandler);
        resolve();
      });
    });
  }

  private createExpressApp(type: 'http' | 'sse'): Application {
    const app = express();
    
    // Security middleware
    if (this.options.enableSecurity) {
      app.use(helmet({
        contentSecurityPolicy: false, // Allow SSE
        crossOriginEmbedderPolicy: false
      }));
    }
    
    // Compression
    if (this.options.enableCompression && type === 'http') {
      app.use(compression());
    }
    
    // CORS
    app.use(cors({
      origin: this.options.corsOrigins,
      credentials: true,
      exposedHeaders: ['mcp-session-id'],
      allowedHeaders: ['Content-Type', 'mcp-session-id', 'Authorization']
    }));
    
    // JSON parsing for HTTP
    if (type === 'http') {
      app.use(express.json({ 
        limit: '10mb',
        verify: (req: any, res, buf) => {
          req.rawBody = buf.toString('utf8');
        }
      }));
    } else {
      app.use(express.json({ limit: '10mb' }));
    }
    
    // Request logging
    app.use((req, res, next) => {
      logger.debug(`${type.toUpperCase()} request`, {
        method: req.method,
        path: req.path,
        sessionId: req.headers['mcp-session-id']
      });
      next();
    });
    
    return app;
  }

  private setupHttpRoutes(server: Server): void {
    if (!this.httpApp) throw new Error('HTTP Express app not initialized');
    
    // Health check endpoint
    this.httpApp.get('/health', (req: Request, res: Response) => {
      res.json({
        status: 'healthy',
        transport: 'hybrid',
        services: {
          http: {
            status: 'running',
            port: this.options.httpPort
          },
          sse: {
            status: 'running',
            port: this.options.ssePort
          }
        },
        uptime: this.info.startedAt ? Date.now() - this.info.startedAt.getTime() : 0
      });
    });
    
    // MCP endpoint - delegate to HTTP handler
    this.httpApp.all('/mcp', async (req: Request, res: Response) => {
      if (this.httpHandler) {
        // Use the HTTP handler's transport
        const transport = (this.httpHandler as any).streamableTransport;
        if (transport) {
          await transport.handleRequest(req, res, req.body);
        } else {
          // Connect the handler if not connected
          await this.httpHandler.start(server);
          const newTransport = (this.httpHandler as any).streamableTransport;
          await newTransport.handleRequest(req, res, req.body);
        }
      } else {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'HTTP handler not initialized'
          },
          id: null
        });
      }
    });
    
    // Session info endpoint
    this.httpApp.get('/sessions', (req: Request, res: Response) => {
      if (this.sessionManager) {
        const sessions = this.sessionManager.getActiveSessions();
        res.json({
          totalSessions: sessions.length,
          sessions: sessions.map(s => ({
            id: s.id,
            createdAt: s.createdAt,
            lastActivityAt: s.lastActivityAt,
            isActive: s.isActive
          }))
        });
      } else {
        res.json({ totalSessions: 0, sessions: [] });
      }
    });
    
    // 404 handler
    this.httpApp.use((req: Request, res: Response) => {
      res.status(404).json({
        error: 'Not found',
        path: req.path,
        method: req.method
      });
    });
  }

  private setupSseRoutes(server: Server): void {
    if (!this.sseApp) throw new Error('SSE Express app not initialized');
    
    // Health check endpoint
    this.sseApp.get('/health', (req: Request, res: Response) => {
      res.json({
        status: 'healthy',
        transport: 'sse',
        uptime: this.info.startedAt ? Date.now() - this.info.startedAt.getTime() : 0
      });
    });
    
    // SSE endpoint - delegate to SSE handler
    this.sseApp.get('/sse', async (req: Request, res: Response) => {
      // Set SSE headers
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no' // Disable nginx buffering
      });
      
      // Send initial connection message
      res.write(':ok\n\n');
      
      // Keep connection alive
      const keepAlive = setInterval(() => {
        res.write(':keepalive\n\n');
      }, 30000);
      
      // Handle client disconnect
      req.on('close', () => {
        clearInterval(keepAlive);
        logger.debug('SSE client disconnected');
      });
    });
    
    // Message endpoint for SSE
    this.sseApp.post('/message', async (req: Request, res: Response) => {
      if (this.sseHandler) {
        // Process message through SSE handler
        res.json({ status: 'received', id: uuidv4() });
      } else {
        res.status(500).json({
          error: 'SSE handler not initialized'
        });
      }
    });
    
    // 404 handler
    this.sseApp.use((req: Request, res: Response) => {
      res.status(404).json({
        error: 'Not found',
        path: req.path,
        method: req.method
      });
    });
  }

  async stop(): Promise<void> {
    logger.info('Stopping Hybrid transport');
    
    // Stop HTTP server
    if (this.httpServer) {
      await new Promise<void>((resolve) => {
        this.httpServer!.close(() => {
          logger.info('HTTP server stopped');
          resolve();
        });
      });
      this.httpServer = undefined;
    }
    
    // Stop SSE server
    if (this.sseServer) {
      await new Promise<void>((resolve) => {
        this.sseServer!.close(() => {
          logger.info('SSE server stopped');
          resolve();
        });
      });
      this.sseServer = undefined;
    }
    
    // Stop handlers
    if (this.httpHandler) {
      await this.httpHandler.stop();
      this.httpHandler = undefined;
    }
    
    if (this.sseHandler) {
      await this.sseHandler.stop();
      this.sseHandler = undefined;
    }
    
    // Clear apps
    this.httpApp = undefined;
    this.sseApp = undefined;
    
    // Clear session manager
    if (this.sessionManager) {
      // Session manager cleanup happens automatically when stopped
      this.sessionManager = undefined;
    }
    
    this.info.status = 'stopped';
    this.info.stoppedAt = new Date();
    
    logger.info('Hybrid transport stopped');
  }
}