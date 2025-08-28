/**
 * MCP Server foundation for OpenWeatherMap integration
 * Provides the core server class with protocol handlers
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { 
  CallToolRequestSchema, 
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
  Tool,
  Resource
} from '@modelcontextprotocol/sdk/types.js';
import { logger } from './logger.js';
import { validateConfig } from './config.js';
import { formatErrorForMCP } from './errors.js';
import { BaseTransportHandler, TransportInfo } from './transports/base.js';

interface ServerInfo {
  name: string;
  version: string;
  description: string;
}

export class WeatherServer {
  private server: Server;
  private startTime: number;
  public readonly serverInfo: ServerInfo;
  private tools: Tool[] = [];
  private resources: Resource[] = [];
  private transportHandler?: BaseTransportHandler;

  constructor() {
    this.serverInfo = {
      name: 'openweathermap-server',
      version: '1.0.0',
      description: 'MCP server for OpenWeatherMap API integration'
    };

    this.startTime = Date.now();

    // Create MCP server instance
    this.server = new Server(
      {
        name: this.serverInfo.name,
        version: this.serverInfo.version
      },
      {
        capabilities: {
          tools: {},
          resources: {}
        }
      }
    );

    // Set up error handler using standard event handling
    this.server.onerror = (error: Error) => {
      logger.error('MCP Server error', { error });
      console.error(JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'error',
        namespace: 'mcp-weather',
        message: 'MCP Server error',
        metadata: {
          error: {
            name: error.name,
            message: error.message,
            stack: error.stack
          }
        }
      }));
    };

    // Set up handlers
    this.setupHandlers();
  }

  /**
   * Sets up MCP protocol handlers
   */
  setupHandlers(): void {
    // Tools list handler
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      logger.debug('Handling tools/list request');
      return {
        tools: this.tools
      };
    });

    // Tool execution handler
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      logger.debug('Handling tool execution', { tool: request.params.name });
      
      try {
        // Tool execution will be implemented when tools are added
        throw new Error(`Tool ${request.params.name} not implemented`);
      } catch (error: any) {
        logger.error('Tool execution failed', { 
          tool: request.params.name, 
          error 
        });
        throw formatErrorForMCP(error);
      }
    });

    // Resources list handler
    this.server.setRequestHandler(ListResourcesRequestSchema, async () => {
      logger.debug('Handling resources/list request');
      return {
        resources: this.resources
      };
    });

    // Resource read handler
    this.server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
      logger.debug('Handling resource read', { uri: request.params.uri });
      
      try {
        // Resource reading will be implemented when resources are added
        throw new Error(`Resource ${request.params.uri} not found`);
      } catch (error: any) {
        logger.error('Resource read failed', { 
          uri: request.params.uri, 
          error 
        });
        throw formatErrorForMCP(error);
      }
    });
  }

  /**
   * Starts the server with a transport handler
   * @param handler - The transport handler to use
   */
  async startWithTransport(handler: BaseTransportHandler): Promise<void> {
    logger.info('Starting WeatherServer with transport', { 
      type: handler.getInfo().type 
    });
    
    this.transportHandler = handler;
    await handler.start(this.server);
    
    logger.info('WeatherServer started successfully');
  }

  /**
   * Starts the server with the given transport (backward compatibility)
   * @param transport - The transport to use (stdio, HTTP, etc.)
   */
  async start(transport: any): Promise<void> {
    try {
      // Validate configuration before starting
      validateConfig();
      
      logger.info('Starting MCP server', {
        transport: transport.constructor.name,
        serverInfo: this.serverInfo
      });

      await this.server.connect(transport);
      
      logger.info('MCP server started successfully');
    } catch (error: any) {
      logger.error('Failed to start MCP server', { error });
      throw error;
    }
  }

  /**
   * Stops the server
   */
  async stop(): Promise<void> {
    try {
      logger.info('Stopping MCP server');
      
      if (this.transportHandler) {
        await this.transportHandler.stop();
      }
      
      await this.server.close();
      logger.info('MCP server stopped');
    } catch (error: any) {
      logger.error('Error stopping MCP server', { error });
      throw error;
    }
  }

  /**
   * Gets the current transport information
   * @returns Transport info or null if no transport is set
   */
  getTransportInfo(): TransportInfo | null {
    return this.transportHandler?.getInfo() || null;
  }

  /**
   * Gets the list of registered tools
   * @returns Array of registered tools
   */
  getRegisteredTools(): Tool[] {
    return this.tools;
  }

  /**
   * Gets the list of registered resources
   * @returns Array of registered resources
   */
  getRegisteredResources(): Resource[] {
    return this.resources;
  }

  /**
   * Gets the server health status
   * @returns Health status object
   */
  getHealthStatus(): {
    status: string;
    uptime: number;
    version: string;
  } {
    return {
      status: 'healthy',
      uptime: Date.now() - this.startTime,
      version: this.serverInfo.version
    };
  }

  /**
   * Registers a tool with the server
   * @param tool - The tool to register
   */
  registerTool(tool: Tool): void {
    this.tools.push(tool);
    logger.debug('Registered tool', { name: tool.name });
  }

  /**
   * Registers a resource with the server
   * @param resource - The resource to register
   */
  registerResource(resource: Resource): void {
    this.resources.push(resource);
    logger.debug('Registered resource', { uri: resource.uri });
  }
}