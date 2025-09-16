// Configuration for the MySQL Connection
import { MySQLConfig } from './types.js';
import * as fs from 'fs';
import * as path from 'path';

// Define log levels
export enum LogLevel {
  ERROR = 0,
  WARN = 1,
  INFO = 2,
  DEBUG = 3
}

// Extended configuration with logging options and MySQL details
export interface ExtendedConfig extends MySQLConfig {
  // Logging configuration
  logLevel: LogLevel;
  enableRequestLogging: boolean;
  enableResponseLogging: boolean;
  
  // Cache configuration
  enableCache: boolean;
  cacheTTLSeconds: number;
  
  // Security configuration
  sanitizeErrorMessages: boolean;
  requestTimeoutMs: number;
  
  // Access control
  readOnlyMode: boolean;
}

// Set up log file location
const LOG_DIR = process.env.MYSQL_LOG_DIR || './logs';
const LOG_FILE = path.join(LOG_DIR, 'mysql-mcp.log');

// Create log directory if it doesn't exist
try {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
} catch (error) {
  // Fall back to console if we can't create log dir
  console.error('Failed to create log directory:', error);
}

// Environment-based configuration
function getConfigForEnvironment(): ExtendedConfig {
  const env = process.env.NODE_ENV || 'development';
  
  // Base configuration
  const baseConfig: ExtendedConfig = {
    // MySQL connection details from environment variables
    host: process.env.MYSQL_HOST || 'localhost',
    port: parseInt(process.env.MYSQL_PORT || '3306', 10),
    user: process.env.MYSQL_USER || '',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE,

    // Logging and other settings from environment variables
    logLevel: parseLogLevel(process.env.MYSQL_LOG_LEVEL),
    enableRequestLogging: parseBoolean(process.env.MYSQL_ENABLE_REQUEST_LOGGING, true),
    enableResponseLogging: parseBoolean(process.env.MYSQL_ENABLE_RESPONSE_LOGGING, false),
    enableCache: parseBoolean(process.env.MYSQL_ENABLE_CACHE, false),
    cacheTTLSeconds: parseInt(process.env.MYSQL_CACHE_TTL_SECONDS || '120', 10),
    sanitizeErrorMessages: parseBoolean(process.env.MYSQL_SANITIZE_ERRORS, true),
    requestTimeoutMs: parseInt(process.env.MYSQL_REQUEST_TIMEOUT_MS || '30000', 10),
    readOnlyMode: parseBoolean(process.env.MYSQL_READ_ONLY_MODE, true)
  };
  
  // Environment-specific overrides (if environment variables are not set)
  if (!process.env.MYSQL_LOG_LEVEL) {
    switch (env) {
      case 'production':
        return {
          ...baseConfig,
          logLevel: LogLevel.ERROR,
          enableRequestLogging: false,
          enableResponseLogging: false,
          sanitizeErrorMessages: true
        };
      case 'test':
        return {
          ...baseConfig,
          logLevel: LogLevel.DEBUG,
          enableCache: false,
          enableRequestLogging: true,
          enableResponseLogging: true
        };
      case 'development':
      default:
        return {
          ...baseConfig,
          logLevel: LogLevel.DEBUG,
          enableRequestLogging: true,
          enableResponseLogging: true,
          sanitizeErrorMessages: false
        };
    }
  }
  
  return baseConfig;
}

// Helper to parse log level from string
function parseLogLevel(level: string | undefined): LogLevel {
  if (!level) return LogLevel.INFO;
  
  switch (level.toLowerCase()) {
    case 'error': return LogLevel.ERROR;
    case 'warn': return LogLevel.WARN;
    case 'info': return LogLevel.INFO;
    case 'debug': return LogLevel.DEBUG;
    default: return LogLevel.INFO;
  }
}

// Helper to parse boolean from environment variables
function parseBoolean(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined) return defaultValue;
  return ['true', '1', 'yes', 'y'].includes(value.toLowerCase());
}

// Export the environment-specific configuration
export const config: ExtendedConfig = getConfigForEnvironment();

// Write message to log file
function writeToFile(level: string, message: string, args: any[]): void {
  try {
    const timestamp = new Date().toISOString();
    let logMessage = `[${timestamp}] ${level}: ${message}`;
    
    if (args.length > 0) {
      // Handle objects and arrays by safely stringifying them
      const argsStr = args.map(arg => {
        if (typeof arg === 'object' && arg !== null) {
          try {
            return JSON.stringify(arg);
          } catch (e) {
            return '[Object could not be stringified]';
          }
        }
        return String(arg);
      }).join(' ');
      
      logMessage += ` ${argsStr}`;
    }
    
    logMessage += '\n';
    
    // Append to log file - use synchronous API to avoid interleaving
    fs.appendFileSync(LOG_FILE, logMessage);
  } catch (error) {
    // Don't use console here to avoid MCP interference
  }
}

// Logger function that respects configured log level
export function log(level: LogLevel, message: string, ...args: any[]): void {
  if (level <= config.logLevel) {
    const levelName = LogLevel[level];
    
    // Always write to file first
    writeToFile(levelName, message, args);
    
    // Only output to stderr for ERROR level when not in MCP mode
    if (level === LogLevel.ERROR && process.env.MCP_PROTOCOL !== 'true') {
      const timestamp = new Date().toISOString();
      console.error(`[${timestamp}] ERROR:`, message, ...args);
    }
  }
}

// Validate configuration at startup
export function validateConfig(): void {
  // Check for essential MySQL connection details
  if (!config.host || !config.user) {
    log(LogLevel.WARN, "MYSQL_HOST or MYSQL_USER environment variables are not set. Using defaults or empty values.");
    // Consider throwing an error if user/host are absolutely required
    // throw new Error("Missing required environment variables. Please set MYSQL_HOST and MYSQL_USER.");
  }
  if (!config.readOnlyMode) {
    log(LogLevel.WARN, "MYSQL_READ_ONLY_MODE is not set to true. The server might allow write operations if not implemented carefully.");
    // Force readOnlyMode to true if needed: config.readOnlyMode = true;
  }

  // Log to file only
  log(LogLevel.INFO, `Starting with configuration for environment: ${process.env.NODE_ENV || 'development'}`);
  log(LogLevel.INFO, `Read-only mode: ${config.readOnlyMode ? 'enabled' : 'disabled (potential risk!)'}`);
  log(LogLevel.DEBUG, 'Configuration:', {
    ...config,
    // Redact sensitive information
    password: config.password ? '[REDACTED]' : '(empty)',
  });
} 