# Simple MySQL MCP Server

MCP (Model Context Protocol) server for interacting with a MySQL database via read-only queries. This integration allows AI assistants to query database information like listing available databases, tables within a database, describing table schemas, and executing simple read-only SQL queries (`SELECT`, `SHOW`, `DESCRIBE`, `EXPLAIN`).

**Important:** This server is designed for **read-only** operations to prevent accidental data modification by the AI assistant. Write operations (`INSERT`, `UPDATE`, `DELETE`, `CREATE`, `ALTER`, etc.) are explicitly blocked.

## Features

- **Read-Only MySQL Access**: Connects to a MySQL server and performs read-only operations.
- **Database Exploration**: List available databases and tables.
- **Schema Introspection**: Describe the structure (columns, types, keys) of specific tables.
- **Read-Only Query Execution**: Run `SELECT`, `SHOW`, `DESCRIBE`, and `EXPLAIN` queries.
- **Security Focused**: Enforces read-only mode by default and checks query types.
- **Connection Pooling**: Uses `mysql2/promise` connection pooling for efficiency.
- **Configurable**: Set connection details and logging via environment variables.

## Tools

This server provides the following read-only tools:

1.  `mcp_mysql_list_databases`
    *   Description: List all databases accessible by the configured user.
    *   Inputs:
        *   None (or `random_string` dummy parameter if required by client).
    *   Returns: A list of database names.

2.  `mcp_mysql_list_tables`
    *   Description: List all tables in the specified database (or the default database defined in the connection).
    *   Inputs:
        *   `database` (optional string): The name of the database to list tables from. If omitted, uses the database specified in the `MYSQL_DATABASE` environment variable or the connection default.
    *   Returns: A list of table names in the specified database.

3.  `mcp_mysql_describe_table`
    *   Description: Show the schema (columns, types, keys, etc.) for the specified table.
    *   Inputs:
        *   `table` (string): The name of the table to describe.
        *   `database` (optional string): The name of the database the table belongs to. If omitted, uses the database specified in the `MYSQL_DATABASE` environment variable or the connection default.
    *   Returns: A description of the table's structure (columns, types, nullability, keys, default values, extra info).

4.  `mcp_mysql_query`
    *   Description: Execute a read-only SQL query (`SELECT`, `SHOW`, `DESCRIBE`, `EXPLAIN`) and return the results.
    *   Inputs:
        *   `sql` (string): The read-only SQL query to execute.
    *   Returns: The results of the query, formatted as text (usually a Markdown table).
    *   **Note**: Only queries starting with `SELECT`, `SHOW`, `DESCRIBE`, or `EXPLAIN` (case-insensitive) are permitted.

## Required Credentials / Configuration

To use this MCP server, you need to configure the connection details for your MySQL server using environment variables.

### Environment Variables

**Required:**

*   `MYSQL_HOST`: The hostname or IP address of your MySQL server.
*   `MYSQL_USER`: The username to connect to the MySQL server.
*   `MYSQL_PASSWORD`: The password for the specified user.

**Optional:**

```bash
# Connection Details
MYSQL_PORT=3306                # Default: 3306
MYSQL_DATABASE=               # Optional: Default database to use if not specified in tools

# Access Control (Strongly Recommended)
MYSQL_READ_ONLY_MODE=true      # Default: true (Keep this enabled for safety)

# Logging Configuration
MYSQL_LOG_LEVEL=info           # Options: error, warn, info, debug (Default: info)
MYSQL_ENABLE_REQUEST_LOGGING=true  # Default: true
MYSQL_ENABLE_RESPONSE_LOGGING=false # Default: false (Enable for debugging, might log data)
MYSQL_LOG_DIR=./logs           # Directory for log files (Default: ./logs)
MYSQL_SANITIZE_ERRORS=true    # Default: true (Prevents potentially sensitive error details)

# Performance/Timeout (Less relevant for simple queries, defaults usually fine)
# MYSQL_REQUEST_TIMEOUT_MS=30000 # Default: 30000ms
```

Create a `.env` file in the server's root directory and add your configuration:

```dotenv
# .env file
MYSQL_HOST=your_mysql_host.com
MYSQL_USER=your_readonly_user
MYSQL_PASSWORD=your_password
MYSQL_DATABASE=your_default_database # Optional

# Keep read-only mode enabled!
MYSQL_READ_ONLY_MODE=true 
```

**Security Note:** It is highly recommended to use a dedicated read-only MySQL user for this server to minimize potential security risks.

## Setup

### Usage with MCP Clients (e.g., Cursor, Langchain)

This MCP server can be integrated with clients that support the Model Context Protocol.

Example configuration for a client (adjust based on your client's specific format):

```json
{
  "mcpServers": {
    "simple-mysql": { 
      "command": "npx",
      "args": [
        "-y",
        "@anht3889/simple-mysql-mcp" 
      ],
      "env": {
        "MCP_PROTOCOL": "true",
        "MYSQL_HOST": "<YOUR_MYSQL_HOST>",
        "MYSQL_USER": "<YOUR_READONLY_USER>",
        "MYSQL_PASSWORD": "<YOUR_PASSWORD>",
        "MYSQL_DATABASE": "<YOUR_DEFAULT_DATABASE>" // Optional
      },
      "workingDirectory": "/path/to/your/simple-mysql-mcp" // Optional: specify if needed
    }
  }
}
```
*(Replace `@anht3889/simple-mysql-mcp` with the actual package name if you publish it, or use a local path for development.)*

## Development

```bash
# Install dependencies
npm install

# Build the TypeScript code
npm run build

# Run the server directly (for testing outside MCP client)
# Note: Won't respond to MCP requests without a client
npm start 

# Run with inspector for debugging (requires an MCP client like @modelcontextprotocol/inspector)
npm run inspect

# Run the inspector against the live npm package (if published)
# npm run inspect-live 
```

## License

MIT License. See the LICENSE file for details.

## Author

Anh Tran 