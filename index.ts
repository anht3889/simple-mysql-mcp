#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

// Import components from modular files
import { validateConfig, config, LogLevel, log } from './config.js';
import { 
  handleListDatabases,
  handleListTables,
  handleDescribeTable,
  handleQuery,
  closeDbPool
} from './handlers.js';
import { normalizeToolName, handleError } from './utils.js';
import {
  ListDatabasesSchema,
  ListTablesSchema,
  DescribeTableSchema,
  QuerySchema
} from './schemas.js';
import { z } from 'zod';

// Import parameter types
import { 
  ListDatabasesParams,
  ListTablesParams,
  DescribeTableParams,
  QueryParams 
} from './types.js';

// Define read-only operations for MySQL
const READ_OPERATIONS = [
  "mcp_mysql_list_databases",
  "mcp_mysql_list_tables",
  "mcp_mysql_describe_table",
  "mcp_mysql_query"
];

const WRITE_OPERATIONS: string[] = [];

// Helper function to check if an operation is allowed in the current mode
function isOperationAllowed(toolName: string): boolean {
  if (READ_OPERATIONS.includes(toolName)) {
    return true;
  }
  log(LogLevel.WARN, `Attempted to call undefined or disallowed tool: ${toolName}`);
  return false;
}

// Global error handler for uncaught exceptions
process.on('uncaughtException', (error) => {
  log(LogLevel.ERROR, "Uncaught exception:", error);
  if (error.message.includes('EADDRINUSE') || 
      error.message.includes('EACCES') || 
      error.message.includes('Cannot find module')) {
    process.exit(1);
  }
});

// Global error handler for unhandled promise rejections
process.on('unhandledRejection', (reason) => {
  log(LogLevel.ERROR, "Unhandled promise rejection:", reason);
});

// Setup signal handlers for graceful shutdown
async function handleShutdown(signal: string) {
  log(LogLevel.INFO, `Received signal ${signal}. Shutting down gracefully...`);
  try {
    // Add any other cleanup tasks here
    await closeDbPool(); 
    log(LogLevel.INFO, 'Server shutdown complete.');
    process.exit(0);
  } catch (error) {
    log(LogLevel.ERROR, 'Error during graceful shutdown:', error);
    process.exit(1); // Exit with error code if shutdown fails
  }
}

process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('SIGINT', () => handleShutdown('SIGINT')); // Handle Ctrl+C

// Create the MCP server
const server = new McpServer({
  name: "simple-mysql-mcp",
  version: "0.1.0"
});

// Register MySQL tools

// List Databases
server.tool(
  "mcp_mysql_list_databases",
  ListDatabasesSchema.shape,
  async (args, extra) => { 
    const toolName = "mcp_mysql_list_databases";
    if (!isOperationAllowed(toolName)) { 
      return { isError: true, content: [{ type: "text", text: `Error: Operation not allowed.` }] };
    }
    try {
      log(LogLevel.DEBUG, `Handling ${toolName} request`, args);
      return await handleListDatabases(args as ListDatabasesParams) as any;
    } catch (error) {
      log(LogLevel.ERROR, `Error in ${toolName} handler:`, error);
      return handleError(error, `listing databases`) as any;
    }
  }
);

// List Tables
server.tool(
  "mcp_mysql_list_tables",
  ListTablesSchema.shape,
  async (args, extra) => { 
    const toolName = "mcp_mysql_list_tables";
    if (!isOperationAllowed(toolName)) { 
      return { isError: true, content: [{ type: "text", text: `Error: Operation not allowed.` }] };
    }
    try {
      log(LogLevel.DEBUG, `Handling ${toolName} request`, args);
      return await handleListTables(args as ListTablesParams) as any;
    } catch (error) {
      log(LogLevel.ERROR, `Error in ${toolName} handler:`, error);
      return handleError(error, `listing tables`) as any;
    }
  }
);

// Describe Table
server.tool(
  "mcp_mysql_describe_table",
  DescribeTableSchema.shape,
  async (args, extra) => { 
    const toolName = "mcp_mysql_describe_table";
    if (!isOperationAllowed(toolName)) { 
      return { isError: true, content: [{ type: "text", text: `Error: Operation not allowed.` }] };
    }
    try {
      log(LogLevel.DEBUG, `Handling ${toolName} request`, args);
      return await handleDescribeTable(args as DescribeTableParams) as any;
    } catch (error) {
      log(LogLevel.ERROR, `Error in ${toolName} handler:`, error);
      return handleError(error, `describing table`) as any;
    }
  }
);

// Query
server.tool(
  "mcp_mysql_query",
  QuerySchema.shape,
  async (args, extra) => { 
    const toolName = "mcp_mysql_query";
    if (!isOperationAllowed(toolName)) { 
      return { isError: true, content: [{ type: "text", text: `Error: Operation not allowed.` }] };
    }
    
    // Basic query validation moved to handleQuery in handlers.ts
    
    try {
      log(LogLevel.DEBUG, `Handling ${toolName} request`, args);
      return await handleQuery(args as QueryParams) as any;
    } catch (error) {
      log(LogLevel.ERROR, `Error in ${toolName} handler:`, error);
      return handleError(error, `executing query`) as any;
    }
  }
);

// Main function to start the server
async function main() {
  log(LogLevel.INFO, `Starting simple-mysql-mcp v0.1.0`);
  try {
    validateConfig();
    log(LogLevel.INFO, "Configuration validated successfully.");
  } catch (error) {
    log(LogLevel.ERROR, "Configuration validation failed:", error);
    console.error("Configuration validation failed:", error instanceof Error ? error.message : error);
    process.exit(1);
  }

  // Assume MCP mode by default - remove the explicit check
  log(LogLevel.INFO, "Attempting to run in MCP mode with StdioServerTransport.");
  try {
      // Instantiate transport without server argument
      const transport = new StdioServerTransport(); 
      // Connect the server to the transport (assuming this pattern for SDK v1.8)
      await server.connect(transport); 
      log(LogLevel.INFO, "MCP server started and listening.");
  } catch (transportError) {
      // Log error if transport setup/connection fails
      log(LogLevel.ERROR, "Failed to start or connect MCP transport:", transportError);
      console.error("Failed to start or connect MCP transport:", transportError);
      // Exit if transport fails, as the server cannot function
      process.exit(1); 
  }
}

main().catch(error => {
  log(LogLevel.ERROR, "Fatal error during server startup:", error);
  console.error("Fatal error during server startup:", error);
  process.exit(1);
}); 