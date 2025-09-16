// Schema definitions for Simple MySQL tools
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

// Schema definitions for parameters

// List Databases: No parameters needed, but MCP might require an object.
// We use a dummy parameter for compatibility if needed.
export const ListDatabasesSchema = z.object({
  random_string: z.string().optional().describe("Dummy parameter for no-parameter tools")
});

// List Tables: Optionally takes a database name.
export const ListTablesSchema = z.object({
  database: z.string().optional().describe("Optional: Specify the database to list tables from. Uses default connection database if omitted.")
});

// Describe Table: Requires table name, optionally database name.
export const DescribeTableSchema = z.object({
  table: z.string().describe("The name of the table to describe."),
  database: z.string().optional().describe("Optional: Specify the database the table belongs to. Uses default connection database if omitted.")
});

// Query: Requires the SQL query string.
export const QuerySchema = z.object({
  sql: z.string().describe("The SQL query to execute (read-only operations like SELECT, SHOW, DESCRIBE, EXPLAIN are allowed).")
});

// Remove Cucumber Studio Schemas
// export const GetProjectSchema = z.object({...});
// ... (remove all other Cucumber Studio schemas)


// Tool definitions for registration with MCP
// This structure might be used by the MCP SDK for registration or inspection.
// We adapt it for our MySQL tools.
export const TOOL_DEFINITIONS = [
  {
    name: "mcp_mysql_list_databases",
    description: "List all databases accessible by the configured user.",
    inputSchema: zodToJsonSchema(ListDatabasesSchema),
  },
  {
    name: "mcp_mysql_list_tables",
    description: "List all tables in the specified database (or the default database).",
    inputSchema: zodToJsonSchema(ListTablesSchema),
  },
  {
    name: "mcp_mysql_describe_table",
    description: "Show the schema (columns, types, keys) for the specified table.",
    inputSchema: zodToJsonSchema(DescribeTableSchema),
  },
  {
    name: "mcp_mysql_query",
    description: "Execute a read-only SQL query (SELECT, SHOW, DESCRIBE, EXPLAIN) and return the results.",
    inputSchema: zodToJsonSchema(QuerySchema),
  }
  // Removed Cucumber Studio tool definitions
]; 