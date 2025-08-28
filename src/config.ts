/**
 * Configuration module for OpenWeatherMap MCP Server
 * Loads and validates environment variables with type safety
 */

import dotenv from 'dotenv';
import { z } from 'zod';

// Load environment variables
dotenv.config();

// Configuration schema
const configSchema = z.object({
  apiKey: z.string().min(1),
  baseUrl: z.string().url(),
  geoUrl: z.string().url(),
  oneCallUrl: z.string().url(),
  rateLimits: z.object({
    calls: z.number().int().positive(),
    window: z.number().int().positive()
  }),
  debug: z.boolean()
});

export type Config = z.infer<typeof configSchema>;

/**
 * Default configuration values
 */
const DEFAULTS = {
  baseUrl: 'https://api.openweathermap.org/data/2.5',
  geoUrl: 'https://api.openweathermap.org/geo/1.0',
  oneCallUrl: 'https://api.openweathermap.org/data/3.0',
  rateLimits: {
    calls: 60,
    window: 60000
  }
} as const;

/**
 * Safely parses an integer from environment variable
 * @param value - The string value to parse
 * @param defaultValue - Default value if parsing fails
 * @returns Parsed integer or default value
 */
function parseIntSafe(value: string | undefined, defaultValue: number): number {
  if (!value) return defaultValue;
  const parsed = parseInt(value, 10);
  return isNaN(parsed) || parsed <= 0 ? defaultValue : parsed;
}

/**
 * Loads configuration from environment variables
 * @returns Parsed configuration object
 */
export function loadConfig(): Config {
  const apiKey = process.env.OPENWEATHER_API_KEY || '';
  
  const rawConfig: Config = {
    apiKey,
    baseUrl: process.env.OPENWEATHER_BASE_URL || DEFAULTS.baseUrl,
    geoUrl: process.env.OPENWEATHER_GEO_URL || DEFAULTS.geoUrl,
    oneCallUrl: process.env.OPENWEATHER_ONECALL_URL || DEFAULTS.oneCallUrl,
    rateLimits: {
      calls: parseIntSafe(process.env.RATE_LIMIT_CALLS, DEFAULTS.rateLimits.calls),
      window: parseIntSafe(process.env.RATE_LIMIT_WINDOW, DEFAULTS.rateLimits.window)
    },
    debug: process.env.DEBUG === 'true'
  };

  return rawConfig;
}

/**
 * Validates configuration
 * @throws Error if configuration is invalid
 */
export function validateConfig(): void {
  const apiKey = process.env.OPENWEATHER_API_KEY;
  
  if (!apiKey || apiKey.trim() === '') {
    throw new Error('OPENWEATHER_API_KEY environment variable is required');
  }
}

/**
 * Deep freezes an object to make it immutable
 */
function deepFreeze<T extends object>(obj: T): Readonly<T> {
  Object.freeze(obj);
  
  Object.getOwnPropertyNames(obj).forEach(prop => {
    const value = (obj as any)[prop];
    if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
      deepFreeze(value);
    }
  });
  
  return obj;
}

// Initialize and export configuration
const configInstance = loadConfig();
export const config: Readonly<Config> = deepFreeze(configInstance);