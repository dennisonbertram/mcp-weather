/**
 * Error handling module for OpenWeatherMap MCP Server
 * Provides custom error classes and error mapping utilities
 */

/**
 * Custom error class for OpenWeatherMap API errors
 */
export class OpenWeatherError extends Error {
  public readonly code: number | string;
  public readonly details: any;

  constructor(message: string, code: number | string, details?: any) {
    super(message);
    this.name = 'OpenWeatherError';
    this.code = code;
    this.details = details;
    
    // Maintain proper stack trace for where error was thrown
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, OpenWeatherError);
    }
  }
}

/**
 * Mapping of HTTP status codes to user-friendly error messages
 */
export const ERROR_CODES: Record<number, string> = {
  400: 'Bad request',
  401: 'Invalid API key',
  404: 'Location not found',
  429: 'Rate limit exceeded',
  500: 'OpenWeatherMap API error',
  502: 'Bad gateway',
  503: 'Service temporarily unavailable',
  504: 'Gateway timeout'
};

/**
 * Creates an OpenWeatherError from an axios error response
 * @param error - The axios error object
 * @returns OpenWeatherError instance
 */
export function createErrorFromResponse(error: any): OpenWeatherError {
  // Handle network errors (no response)
  if (!error.response) {
    if (error.code === 'ECONNABORTED') {
      return new OpenWeatherError(
        'Request timeout',
        'TIMEOUT',
        {
          endpoint: error.config?.url,
          message: error.message
        }
      );
    }
    
    return new OpenWeatherError(
      `Network Error: ${error.message}`,
      'NETWORK_ERROR',
      {
        endpoint: error.config?.url,
        code: error.code,
        message: error.message
      }
    );
  }

  // Handle HTTP errors with response
  const status = error.response.status;
  const apiMessage = error.response.data?.message || error.response.statusText;
  const errorMessage = ERROR_CODES[status] || `HTTP ${status} error`;
  
  const fullMessage = apiMessage 
    ? `${errorMessage}: ${apiMessage}`
    : errorMessage;

  return new OpenWeatherError(
    fullMessage,
    status,
    {
      endpoint: error.config?.url,
      params: error.config?.params,
      response: error.response.data
    }
  );
}

/**
 * Determines if an error is retryable
 * @param error - The error to check
 * @returns True if the error is retryable
 */
export function isRetryableError(error: OpenWeatherError): boolean {
  // Network and timeout errors are retryable
  if (error.code === 'NETWORK_ERROR' || error.code === 'TIMEOUT') {
    return true;
  }
  
  // Check HTTP status codes
  if (typeof error.code === 'number') {
    // Retryable status codes
    const retryableStatuses = [429, 502, 503, 504];
    return retryableStatuses.includes(error.code);
  }
  
  return false;
}

/**
 * Formats an error for MCP protocol response
 * @param error - The error to format
 * @returns MCP-compliant error object
 */
export function formatErrorForMCP(error: Error): {
  code: number;
  message: string;
  data: any;
} {
  if (error instanceof OpenWeatherError) {
    return {
      code: -32603, // Internal error code for MCP
      message: `OpenWeatherMap API error: ${error.message}`,
      data: {
        type: 'OpenWeatherError',
        details: {
          statusCode: error.code,
          ...error.details
        }
      }
    };
  }
  
  // Handle generic errors
  return {
    code: -32603,
    message: `Internal error: ${error.message}`,
    data: {
      type: error.name || 'Error'
    }
  };
}