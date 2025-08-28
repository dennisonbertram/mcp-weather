/**
 * Logging module for OpenWeatherMap MCP Server
 * Provides structured logging with configurable levels
 */

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3
}

export interface LoggerOptions {
  namespace?: string;
  minLevel?: LogLevel;
}

export interface Logger {
  debug(message: string, metadata?: any): void;
  info(message: string, metadata?: any): void;
  warn(message: string, metadata?: any): void;
  error(message: string, metadata?: any): void;
}

interface LogEntry {
  timestamp: string;
  level: string;
  namespace: string;
  message: string;
  metadata?: any;
}

/**
 * Gets the minimum log level from environment
 */
function getMinLogLevel(): LogLevel {
  const envLevel = process.env.LOG_LEVEL?.toUpperCase();
  
  switch (envLevel) {
    case 'DEBUG':
      return LogLevel.DEBUG;
    case 'INFO':
      return LogLevel.INFO;
    case 'WARN':
      return LogLevel.WARN;
    case 'ERROR':
      return LogLevel.ERROR;
    default:
      return LogLevel.INFO;
  }
}

/**
 * Checks if debug mode is enabled
 */
function isDebugEnabled(): boolean {
  return process.env.DEBUG === 'true';
}

/**
 * Serializes error objects for logging
 */
function serializeError(error: Error): any {
  return {
    name: error.name,
    message: error.message,
    stack: error.stack
  };
}

/**
 * Processes metadata for logging
 */
function processMetadata(metadata: any): any {
  if (!metadata) return undefined;
  
  // Handle error objects
  if (metadata.error instanceof Error) {
    return {
      ...metadata,
      error: serializeError(metadata.error)
    };
  }
  
  return metadata;
}

/**
 * Creates a new logger instance
 * @param options - Logger configuration options
 * @returns Logger instance
 */
export function createLogger(options?: LoggerOptions): Logger {
  const namespace = options?.namespace || 'mcp-weather';
  const debugEnabled = isDebugEnabled();
  // If debug is enabled, ensure minLevel allows debug messages
  const envMinLevel = options?.minLevel ?? getMinLogLevel();
  const minLevel = debugEnabled && envMinLevel > LogLevel.DEBUG ? LogLevel.DEBUG : envMinLevel;

  /**
   * Internal logging function
   */
  function log(level: LogLevel, levelName: string, message: string, metadata?: any): void {
    // Check if this log level should be output
    if (level < minLevel) {
      return;
    }

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: levelName,
      namespace,
      message,
      metadata: processMetadata(metadata)
    };

    const output = JSON.stringify(entry);

    // Output to appropriate console method
    switch (level) {
      case LogLevel.ERROR:
        console.error(output);
        break;
      case LogLevel.WARN:
        console.warn(output);
        break;
      default:
        console.log(output);
    }
  }

  return {
    debug(message: string, metadata?: any): void {
      log(LogLevel.DEBUG, 'debug', message, metadata);
    },

    info(message: string, metadata?: any): void {
      log(LogLevel.INFO, 'info', message, metadata);
    },

    warn(message: string, metadata?: any): void {
      log(LogLevel.WARN, 'warn', message, metadata);
    },

    error(message: string, metadata?: any): void {
      log(LogLevel.ERROR, 'error', message, metadata);
    }
  };
}

// Default logger instance
export const logger = createLogger();