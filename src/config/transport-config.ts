/**
 * Enhanced Transport Configuration System for MCP Weather Server
 * Provides transport-specific configuration with security and validation
 */

import { config as dotenv } from 'dotenv';
import { z } from 'zod';
import path from 'path';
import fs from 'fs';

// Load environment variables
dotenv();

// Transport configuration schemas
const StdioConfigSchema = z.object({
  type: z.literal('stdio'),
  buffering: z.boolean().default(false),
  encoding: z.enum(['utf8', 'ascii']).default('utf8')
});

const HttpConfigSchema = z.object({
  type: z.literal('http'),
  port: z.number().min(1).max(65535).default(3000),
  host: z.string().default('0.0.0.0'),
  cors: z.object({
    origins: z.array(z.string()).default(['*']),
    credentials: z.boolean().default(true),
    maxAge: z.number().default(86400)
  }).default({}),
  security: z.object({
    enableHelmet: z.boolean().default(true),
    enableDnsProtection: z.boolean().default(true),
    allowedHosts: z.array(z.string()).default(['localhost', '127.0.0.1']),
    trustProxy: z.boolean().default(false)
  }).default({}),
  compression: z.object({
    enabled: z.boolean().default(true),
    level: z.number().min(-1).max(9).default(6),
    threshold: z.number().default(1024)
  }).default({}),
  limits: z.object({
    requestSize: z.string().default('10mb'),
    uploadSize: z.string().default('50mb'),
    parameterLimit: z.number().default(1000)
  }).default({})
});

const SseConfigSchema = z.object({
  type: z.literal('sse'),
  port: z.number().min(1).max(65535).default(3001),
  host: z.string().default('0.0.0.0'),
  endpoint: z.string().default('/sse'),
  messageEndpoint: z.string().default('/message'),
  keepAlive: z.object({
    enabled: z.boolean().default(true),
    interval: z.number().min(1000).default(30000),
    timeout: z.number().default(120000)
  }).default({}),
  cors: z.object({
    origins: z.array(z.string()).default(['*']),
    credentials: z.boolean().default(true)
  }).default({})
});

const SessionConfigSchema = z.object({
  maxSessions: z.number().min(1).default(100),
  sessionTimeout: z.number().min(60000).default(3600000),
  inactivityTimeout: z.number().min(60000).default(1800000),
  cleanupInterval: z.number().min(10000).default(60000),
  enableMetrics: z.boolean().default(true),
  storage: z.enum(['memory', 'redis']).default('memory')
});

const RateLimitConfigSchema = z.object({
  enabled: z.boolean().default(false),
  windowMs: z.number().min(1000).default(60000),
  maxRequests: z.number().min(1).default(100),
  skipSuccessfulRequests: z.boolean().default(false),
  keyGenerator: z.enum(['ip', 'session', 'custom']).default('ip')
});

const AuthConfigSchema = z.object({
  enabled: z.boolean().default(false),
  type: z.enum(['none', 'apikey', 'jwt', 'oauth']).default('none'),
  apiKeys: z.array(z.string()).optional(),
  jwtSecret: z.string().optional(),
  oauthProvider: z.string().optional()
});

const LoggingConfigSchema = z.object({
  level: z.enum(['error', 'warn', 'info', 'debug', 'trace']).default('info'),
  format: z.enum(['json', 'text', 'pretty']).default('json'),
  transports: z.array(z.enum(['console', 'file', 'syslog'])).default(['console']),
  file: z.object({
    path: z.string().default('./logs'),
    filename: z.string().default('mcp-weather.log'),
    maxSize: z.string().default('10m'),
    maxFiles: z.number().default(5)
  }).optional()
});

// Master configuration schema
const TransportConfigSchema = z.object({
  transport: z.discriminatedUnion('type', [
    StdioConfigSchema,
    HttpConfigSchema,
    SseConfigSchema
  ]),
  session: SessionConfigSchema,
  rateLimit: RateLimitConfigSchema,
  auth: AuthConfigSchema,
  logging: LoggingConfigSchema,
  weather: z.object({
    apiKey: z.string(),
    baseUrl: z.string().url().default('https://api.openweathermap.org/data/2.5'),
    timeout: z.number().min(1000).default(10000),
    retries: z.number().min(0).default(3),
    cache: z.object({
      enabled: z.boolean().default(true),
      ttl: z.number().min(0).default(300000),
      maxSize: z.number().min(0).default(100)
    }).default({})
  })
});

export type TransportConfig = z.infer<typeof TransportConfigSchema>;

export class ConfigurationManager {
  private config?: TransportConfig;
  private configPath?: string;

  constructor() {
    this.loadConfiguration();
  }

  private loadConfiguration(): void {
    try {
      // Check for config file first
      const configFile = this.findConfigFile();
      
      if (configFile) {
        this.loadFromFile(configFile);
      } else {
        this.loadFromEnvironment();
      }
    } catch (error) {
      // Silently handle errors during construction, but log them
      console.error('Failed to load configuration', error);
      // Load minimal default configuration
      this.loadDefaultConfiguration();
    }
  }

  private findConfigFile(): string | undefined {
    const configPaths = [
      './mcp-weather.config.json',
      './config/mcp-weather.json',
      path.join(process.env.HOME || '', '.mcp-weather/config.json')
    ];
    
    for (const configPath of configPaths) {
      if (fs.existsSync(configPath)) {
        return configPath;
      }
    }
    
    return undefined;
  }

  private loadFromFile(filePath: string): void {
    const fileContent = fs.readFileSync(filePath, 'utf8');
    const rawConfig = JSON.parse(fileContent);
    this.config = TransportConfigSchema.parse(rawConfig);
    this.configPath = filePath;
  }

  private loadFromEnvironment(): void {
    // Detect transport type
    const transportType = this.detectTransportType();
    
    // Build configuration from environment variables
    const config: any = {
      transport: this.buildTransportConfig(transportType),
      session: this.buildSessionConfig(),
      rateLimit: this.buildRateLimitConfig(),
      auth: this.buildAuthConfig(),
      logging: this.buildLoggingConfig(),
      weather: {
        apiKey: process.env.OPENWEATHER_API_KEY || '',
        baseUrl: process.env.OPENWEATHER_BASE_URL,
        timeout: parseInt(process.env.OPENWEATHER_TIMEOUT || '10000'),
        retries: parseInt(process.env.OPENWEATHER_RETRIES || '3'),
        cache: {
          enabled: process.env.CACHE_ENABLED !== 'false',
          ttl: parseInt(process.env.CACHE_TTL || '300000'),
          maxSize: parseInt(process.env.CACHE_MAX_SIZE || '100')
        }
      }
    };
    
    this.config = TransportConfigSchema.parse(config);
  }

  private loadDefaultConfiguration(): void {
    // Minimal default configuration
    this.config = TransportConfigSchema.parse({
      transport: { type: 'stdio' },
      session: {},
      rateLimit: {},
      auth: {},
      logging: {},
      weather: {
        apiKey: '',
        baseUrl: 'https://api.openweathermap.org/data/2.5'
      }
    });
  }

  private detectTransportType(): 'stdio' | 'http' | 'sse' {
    const args = process.argv;
    if (args.includes('--http')) return 'http';
    if (args.includes('--sse')) return 'sse';
    return (process.env.MCP_TRANSPORT as any) || 'stdio';
  }

  private buildTransportConfig(type: 'stdio' | 'http' | 'sse'): any {
    switch (type) {
      case 'http':
        return {
          type: 'http',
          port: parseInt(process.env.MCP_HTTP_PORT || '3000'),
          host: process.env.MCP_HTTP_HOST || '0.0.0.0',
          cors: {
            origins: process.env.MCP_CORS_ORIGINS?.split(',') || ['*'],
            credentials: process.env.MCP_CORS_CREDENTIALS !== 'false',
            maxAge: parseInt(process.env.MCP_CORS_MAX_AGE || '86400')
          },
          security: {
            enableHelmet: process.env.MCP_ENABLE_HELMET !== 'false',
            enableDnsProtection: process.env.MCP_ENABLE_DNS_PROTECTION !== 'false',
            allowedHosts: process.env.MCP_ALLOWED_HOSTS?.split(',') || ['localhost', '127.0.0.1'],
            trustProxy: process.env.MCP_TRUST_PROXY === 'true'
          },
          compression: {
            enabled: process.env.MCP_COMPRESSION !== 'false',
            level: parseInt(process.env.MCP_COMPRESSION_LEVEL || '6'),
            threshold: parseInt(process.env.MCP_COMPRESSION_THRESHOLD || '1024')
          },
          limits: {
            requestSize: process.env.MCP_REQUEST_SIZE || '10mb',
            uploadSize: process.env.MCP_UPLOAD_SIZE || '50mb',
            parameterLimit: parseInt(process.env.MCP_PARAMETER_LIMIT || '1000')
          }
        };
      
      case 'sse':
        return {
          type: 'sse',
          port: parseInt(process.env.MCP_SSE_PORT || '3001'),
          host: process.env.MCP_SSE_HOST || '0.0.0.0',
          endpoint: process.env.MCP_SSE_ENDPOINT || '/sse',
          messageEndpoint: process.env.MCP_SSE_MESSAGE_ENDPOINT || '/message',
          keepAlive: {
            enabled: process.env.MCP_SSE_KEEPALIVE !== 'false',
            interval: parseInt(process.env.MCP_SSE_KEEPALIVE_INTERVAL || '30000'),
            timeout: parseInt(process.env.MCP_SSE_KEEPALIVE_TIMEOUT || '120000')
          },
          cors: {
            origins: process.env.MCP_CORS_ORIGINS?.split(',') || ['*'],
            credentials: process.env.MCP_CORS_CREDENTIALS !== 'false'
          }
        };
      
      default:
        return {
          type: 'stdio',
          buffering: process.env.MCP_STDIO_BUFFERING === 'true',
          encoding: process.env.MCP_STDIO_ENCODING || 'utf8'
        };
    }
  }

  private buildSessionConfig(): any {
    return {
      maxSessions: parseInt(process.env.MCP_MAX_SESSIONS || '100'),
      sessionTimeout: parseInt(process.env.MCP_SESSION_TIMEOUT || '3600000'),
      inactivityTimeout: parseInt(process.env.MCP_INACTIVITY_TIMEOUT || '1800000'),
      cleanupInterval: parseInt(process.env.MCP_CLEANUP_INTERVAL || '60000'),
      enableMetrics: process.env.MCP_ENABLE_METRICS !== 'false',
      storage: process.env.MCP_SESSION_STORAGE || 'memory'
    };
  }

  private buildRateLimitConfig(): any {
    return {
      enabled: process.env.MCP_RATE_LIMIT === 'true',
      windowMs: parseInt(process.env.MCP_RATE_LIMIT_WINDOW || '60000'),
      maxRequests: parseInt(process.env.MCP_RATE_LIMIT_MAX || '100'),
      skipSuccessfulRequests: process.env.MCP_RATE_LIMIT_SKIP_SUCCESS === 'true',
      keyGenerator: process.env.MCP_RATE_LIMIT_KEY_GENERATOR || 'ip'
    };
  }

  private buildAuthConfig(): any {
    return {
      enabled: process.env.MCP_AUTH_ENABLED === 'true',
      type: process.env.MCP_AUTH_TYPE || 'none',
      apiKeys: process.env.MCP_API_KEYS?.split(','),
      jwtSecret: process.env.MCP_JWT_SECRET,
      oauthProvider: process.env.MCP_OAUTH_PROVIDER
    };
  }

  private buildLoggingConfig(): any {
    return {
      level: process.env.LOG_LEVEL || 'info',
      format: process.env.LOG_FORMAT || 'json',
      transports: process.env.LOG_TRANSPORTS?.split(',') || ['console'],
      file: process.env.LOG_FILE_ENABLED === 'true' ? {
        path: process.env.LOG_FILE_PATH || './logs',
        filename: process.env.LOG_FILE_NAME || 'mcp-weather.log',
        maxSize: process.env.LOG_FILE_MAX_SIZE || '10m',
        maxFiles: parseInt(process.env.LOG_FILE_MAX_FILES || '5')
      } : undefined
    };
  }

  getConfig(): TransportConfig {
    if (!this.config) {
      throw new Error('Configuration not loaded');
    }
    return this.config;
  }

  getTransportConfig(): TransportConfig['transport'] {
    return this.getConfig().transport;
  }

  getSessionConfig(): TransportConfig['session'] {
    return this.getConfig().session;
  }

  getRateLimitConfig(): TransportConfig['rateLimit'] {
    return this.getConfig().rateLimit;
  }

  getAuthConfig(): TransportConfig['auth'] {
    return this.getConfig().auth;
  }

  validateConfig(): void {
    const config = this.getConfig();
    
    // Validate weather API key
    if (!config.weather.apiKey || config.weather.apiKey.trim() === '') {
      throw new Error('OpenWeather API key is required');
    }
    
    // Validate auth configuration
    if (config.auth.enabled) {
      switch (config.auth.type) {
        case 'apikey':
          if (!config.auth.apiKeys || config.auth.apiKeys.length === 0) {
            throw new Error('API keys required when auth type is apikey');
          }
          break;
        case 'jwt':
          if (!config.auth.jwtSecret) {
            throw new Error('JWT secret required when auth type is jwt');
          }
          break;
        case 'oauth':
          if (!config.auth.oauthProvider) {
            throw new Error('OAuth provider required when auth type is oauth');
          }
          break;
      }
    }
  }

  saveConfig(filePath?: string): void {
    const savePath = filePath || this.configPath || './mcp-weather.config.json';
    fs.writeFileSync(savePath, JSON.stringify(this.config, null, 2));
    this.configPath = savePath;
  }
}

// Export singleton
export const configManager = new ConfigurationManager();