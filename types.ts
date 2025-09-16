// Types and interfaces for the Simple MySQL MCP server
// Cannot import McpToolResponseContentItem directly, defining structure based on errors

// Configuration for the MySQL connection
export interface MySQLConfig {
  host: string;
  port: number;
  user: string;
  password?: string; // Password might be optional depending on auth
  database?: string; // Optional: specify a default database
}

// Define ToolResponse based on SDK expectation (primarily text content for this server)
export interface ToolResponse {
  // Structure based on SDK error messages for v1.8.0
  content: Array<
    { type: 'text'; text: string; [key: string]: unknown; } | 
    { type: 'image'; data: string; mimeType: string; [key: string]: unknown; } | 
    { type: 'resource'; resource: { text: string; uri: string; mimeType?: string; [key: string]: unknown } | { uri: string; blob: string; mimeType?: string; [key: string]: unknown }; [key: string]: unknown; }
  >;
  isError?: boolean; // Add isError flag as seen in SDK usage
  _meta?: Record<string, any>; // Optional metadata
}

// Schema parameter types for MySQL operations
export interface ListDatabasesParams { 
  // No parameters needed for listing databases
  // Add a dummy parameter if MCP requires it
  random_string?: string;
}

export interface ListTablesParams {
  database?: string; // Optional: Specify database, otherwise use default from config
}

export interface DescribeTableParams {
  table: string;
  database?: string; // Optional: Specify database, otherwise use default from config
}

export interface QueryParams {
  sql: string; // The SQL query to execute
}

// Basic types for MySQL results (can be expanded)
export interface DatabaseInfo {
  database_name: string;
}

export interface TableInfo {
  table_name: string;
}

export interface ColumnDescription {
  Field: string;
  Type: string;
  Null: 'YES' | 'NO';
  Key: string; // e.g., 'PRI' for primary key
  Default: string | null;
  Extra: string; // e.g., 'auto_increment'
}

// Generic type for query results - adjust as needed for better typing
export type QueryResult = Array<Record<string, any>>; 