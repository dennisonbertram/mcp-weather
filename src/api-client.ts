/**
 * API Client module for OpenWeatherMap MCP Server
 * Provides HTTP client with rate limiting and retry logic
 */

import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';
import PQueue from 'p-queue';
import { config } from './config.js';
import { createErrorFromResponse, isRetryableError, OpenWeatherError } from './errors.js';

export interface ApiClientOptions {
  baseURL?: string;
  timeout?: number;
  maxRetries?: number;
  rateLimits?: {
    calls: number;
    window: number;
  };
}

export interface ApiClient {
  get<T = any>(url: string, config?: AxiosRequestConfig): Promise<AxiosResponse<T>>;
  post<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<AxiosResponse<T>>;
}

/**
 * Creates an API client with rate limiting and retry logic
 * @param options - Client configuration options
 * @returns Configured API client
 */
export function createApiClient(options?: ApiClientOptions): ApiClient {
  const opts = {
    baseURL: options?.baseURL || config.baseUrl,
    timeout: options?.timeout || 10000,
    maxRetries: options?.maxRetries || 3,
    rateLimits: options?.rateLimits || config.rateLimits
  };

  // Create axios instance
  const axiosInstance: AxiosInstance = axios.create({
    baseURL: opts.baseURL,
    timeout: opts.timeout,
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json'
    }
  });

  // Add request interceptor to inject API key
  axiosInstance.interceptors.request.use(
    (requestConfig) => {
      if (!requestConfig.params) {
        requestConfig.params = {};
      }
      // Use API key from environment or config
      requestConfig.params.appid = process.env.OPENWEATHER_API_KEY || config.apiKey;
      return requestConfig;
    },
    (error) => Promise.reject(error)
  );

  // Add response interceptor for error handling
  axiosInstance.interceptors.response.use(
    (response) => response,
    (error) => {
      const weatherError = createErrorFromResponse(error);
      return Promise.reject(weatherError);
    }
  );

  // Create rate limiter
  const queue = new PQueue({
    concurrency: opts.rateLimits.calls,
    interval: opts.rateLimits.window,
    intervalCap: opts.rateLimits.calls
  });

  /**
   * Wraps axios request with rate limiting and retry logic
   */
  async function makeRequest<T>(
    method: 'get' | 'post',
    url: string,
    dataOrConfig?: any,
    config?: AxiosRequestConfig
  ): Promise<AxiosResponse<T>> {
    let lastError: any = null;
    let retries = 0;

    while (retries <= opts.maxRetries) {
      try {
        // Add to rate limit queue
        const response = await queue.add(async () => {
          if (method === 'get') {
            return axiosInstance.get<T>(url, dataOrConfig);
          } else {
            return axiosInstance.post<T>(url, dataOrConfig, config);
          }
        });

        return response as AxiosResponse<T>;
      } catch (error) {
        // Convert to OpenWeatherError if not already
        if (!(error instanceof OpenWeatherError)) {
          lastError = createErrorFromResponse(error);
        } else {
          lastError = error;
        }

        // Check if error is retryable
        if (!isRetryableError(lastError) || retries >= opts.maxRetries) {
          throw lastError;
        }

        // Exponential backoff
        const delay = Math.min(1000 * Math.pow(2, retries), 10000);
        await new Promise(resolve => setTimeout(resolve, delay));
        
        retries++;
      }
    }

    throw lastError || new OpenWeatherError('Max retries exceeded', 'MAX_RETRIES');
  }

  return {
    get<T = any>(url: string, config?: AxiosRequestConfig): Promise<AxiosResponse<T>> {
      return makeRequest<T>('get', url, config);
    },

    post<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<AxiosResponse<T>> {
      return makeRequest<T>('post', url, data, config);
    }
  };
}