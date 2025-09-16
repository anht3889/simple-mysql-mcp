// Handlers for Simple MySQL MCP tools
import mysql from 'mysql2/promise';
import { config, LogLevel, log } from './config.js';
import { 
  createSuccessResponse, 
  handleError,
  formatResultsAsText, // We'll need to create this helper
  formatSchemaAsText, // We'll need to create this helper
  createErrorResponse // Added for validation errors
} from './utils.js';
import { 
  ListDatabasesParams,
  ListTablesParams,
  DescribeTableParams,
  QueryParams,
  ToolResponse,
  DatabaseInfo,
  TableInfo,
  ColumnDescription,
  QueryResult
} from './types.js';

// Database connection pool (initialized lazily)
let pool: mysql.Pool | null = null;

async function getDbPool(): Promise<mysql.Pool> {
  if (!pool) {
    try {
      pool = mysql.createPool({
        host: config.host,
        port: config.port,
        user: config.user,
        password: config.password,
        database: config.database, // Use default database from config if provided
        waitForConnections: true,
        connectionLimit: 10, // Adjust as needed
        queueLimit: 0,
        namedPlaceholders: true,
        // Add SSL options if required for your connection
        // ssl: {
        //   ca: fs.readFileSync('/path/to/ca-cert.pem'),
        //   key: fs.readFileSync('/path/to/client-key.pem'),
        //   cert: fs.readFileSync('/path/to/client-cert.pem')
        // }
      });
      // Test the connection
      const connection = await pool.getConnection();
      log(LogLevel.INFO, 'Successfully connected to MySQL database.');
      connection.release();
    } catch (error) {
      log(LogLevel.ERROR, 'Failed to create MySQL connection pool:', error);
      // Rethrow or handle error appropriately, maybe prevent server start?
      throw error; 
    }
  }
  return pool;
}

// Validate database/table name to prevent SQL injection
function validateIdentifier(name: string): boolean {
  // Allow only alphanumeric characters, underscores, and $
  // Disallow names that might conflict with SQL keywords or internal structures
  if (!/^[a-zA-Z0-9_$]+$/.test(name) || name.length > 64) { // Added length check
    log(LogLevel.WARN, `Invalid identifier detected: ${name}`);
    return false;
  }
  // Optional: Add checks against reserved keywords if necessary
  return true;
}

/**
 * Handle listing databases
 */
export async function handleListDatabases(params: ListDatabasesParams) {
  try {
    const dbPool = await getDbPool();
    const [rows] = await dbPool.query<mysql.RowDataPacket[]>('SHOW DATABASES;');
    
    // Extract database names
    const databases: DatabaseInfo[] = rows.map((row: any) => ({ 
        database_name: row['Database'] 
    }));

    return createSuccessResponse(formatResultsAsText(databases));

  } catch (error) {
    return handleError(error, "listing databases");
  }
}

/**
 * Handle listing tables in a database
 */
export async function handleListTables(params: ListTablesParams) {
  const targetDatabase = params.database || config.database;
  if (!targetDatabase) {
      return handleError(new Error('No database specified in request or configuration.'), 'listing tables');
  }
  // Validate identifier
  if (!validateIdentifier(targetDatabase)) {
      return createErrorResponse(`Error listing tables: Invalid database name '${targetDatabase}'.`);
  }
  try {
    const dbPool = await getDbPool();
    // Ensure the database name is properly escaped to prevent SQL injection
    const sql = `SHOW TABLES FROM ${mysql.escapeId(targetDatabase)};`;
    const [rows] = await dbPool.query<mysql.RowDataPacket[]>(sql);

    // Extract table names
    const key = `Tables_in_${targetDatabase}`;
    const tables: TableInfo[] = rows.map((row: any) => ({ 
      table_name: row[key] 
    }));

    return createSuccessResponse(formatResultsAsText(tables));

  } catch (error) {
    return handleError(error, `listing tables in database ${targetDatabase}`);
  }
}

/**
 * Handle describing a table schema
 */
export async function handleDescribeTable(params: DescribeTableParams) {
  const targetDatabase = params.database || config.database;
  if (!targetDatabase) {
      return handleError(new Error('No database specified in request or configuration.'), 'describing table');
  }
  if (!params.table) {
      return handleError(new Error('Table name parameter (table) is required.'), 'describing table');
  }
  // Validate identifiers
  if (!validateIdentifier(targetDatabase)) {
      return createErrorResponse(`Error describing table: Invalid database name '${targetDatabase}'.`);
  }
  if (!validateIdentifier(params.table)) {
      return createErrorResponse(`Error describing table: Invalid table name '${params.table}'.`);
  }

  try {
    const dbPool = await getDbPool();
    // Use DESCRIBE or SHOW COLUMNS, ensuring table and database names are escaped
    const sql = `DESCRIBE ${mysql.escapeId(targetDatabase)}.${mysql.escapeId(params.table)};`;
    const [rows] = await dbPool.query<mysql.RowDataPacket[]>(sql);

    // The result of DESCRIBE directly maps to ColumnDescription
    const schema: ColumnDescription[] = rows.map((row: any) => ({
        Field: row.Field,
        Type: row.Type,
        Null: row.Null,
        Key: row.Key,
        Default: row.Default,
        Extra: row.Extra
    }));

    return createSuccessResponse(formatSchemaAsText(schema, params.table));

  } catch (error) {
    return handleError(error, `describing table ${targetDatabase}.${params.table}`);
  }
}

/**
 * Handle executing a read-only SQL query
 */
export async function handleQuery(params: QueryParams) {
  // Basic validation already done in index.ts, but can add more here if needed
  if (!params.sql) {
      return handleError(new Error('SQL query parameter (sql) is required.'), 'executing query');
  }

  // Enhanced security validation
  const query = params.sql;
  const normalizedQuery = query.trim().toLowerCase();
  const queryMaxLength = 10000; // Limit query length

  log(LogLevel.DEBUG, `Executing query (first 100 chars): ${query.substring(0, 100)}${query.length > 100 ? '...' : ''}`);

  // Check query length
  if (query.length > queryMaxLength) {
    log(LogLevel.WARN, `Query length (${query.length}) exceeds limit (${queryMaxLength})`);
    return createErrorResponse('Error: Query is too long.');
  }

  // Comprehensive check for disallowed SQL commands and patterns
  // Note: This list is not exhaustive and might need refinement based on specific security needs.
  const disallowedPatterns = [
    /\binsert\b/i, 
    /\bupdate\b/i, 
    /\bdelete\b/i, 
    /\bdrop\b/i, 
    /\balter\b/i, 
    /\bcreate\b/i, 
    /\brename\b/i, 
    /\breplace\b/i,
    /\btruncate\b/i,
    /\bgrant\b/i,
    /\brevoke\b/i,
    /\bload\s+data\b/i, // More specific LOAD check
    /\bload\s+xml\b/i,
    /\binto\s+(?:out|dump)file\b/i,
    /\bexec\b/i, // EXEC can be used in some contexts
    /\bexecute\b/i, // For prepared statements, might need care if allowing EXECUTE IMMEDIATE
    /\bcall\b/i, // Block stored procedures
    /\bhandler\b/i,
    /\bdo\b/i,
    /\bdeclare\b/i,
    /set\s+@/i, // Block setting user variables
    /information_schema\./i, // Block direct access, though SHOW/DESCRIBE use it indirectly
    /performance_schema\./i,
    /mysql\./i, // Block access to mysql system database
    /sys\./i,
    /\bsleep\s*\(/i, // Prevent denial-of-service
    /\bbenchmark\s*\(/i,
    /\bpg_sleep\s*\(/i, // Just in case (though it's postgres)
    /\waitfor\s+delay\b/i, // SQL Server specific, but good to block
    /@@(version|servername|pack_received)/i, // Block sensitive variables
    /\buser\s*\(\)/i,
    /\bdatabase\s*\(\)/i,
    /\bsession_user\s*\(\)/i,
    /\bcurrent_user\s*\(\)/i,
    /\bsystem_user\s*\(\)/i,
    /\/\*[!#]/i, // Block MySQL executable comments
    /--(?![\r\n\s])|\/\*/i, // Basic comment blocking (adjust regex if comments needed)
    /;\s*(?:--|\/\*|$)/i, // Attempt to block secondary statements after ;
  ];

  if (disallowedPatterns.some(pattern => pattern.test(normalizedQuery))) {
    log(LogLevel.WARN, 'Attempted to execute disallowed query pattern', { query: query });
    return createErrorResponse('Error: Query contains disallowed SQL commands, patterns, or attempts access to system schemas.');
  }

  // Limit to only safe query prefixes (redundant with pattern check but adds clarity)
  if (!normalizedQuery.startsWith('select') && 
      !normalizedQuery.startsWith('show') && 
      !normalizedQuery.startsWith('describe') &&
      !normalizedQuery.startsWith('explain')) {
    log(LogLevel.WARN, 'Attempted to execute query with disallowed prefix', { query: query });
    return createErrorResponse('Error: Only SELECT, SHOW, DESCRIBE, and EXPLAIN queries are allowed.');
  }
  
  // Check if readOnlyMode is enforced (optional, depends if config flag should override code checks)
  // if (config.readOnlyMode === false) {
  //     log(LogLevel.WARN, 'Read-only mode is disabled in config, potential security risk.');
  //     // return createErrorResponse('Error: Server is not configured for read-only operations.'); 
  // }

  try {
    const dbPool = await getDbPool();
    // Set a statement timeout for the connection? Requires specific setup or query hints.
    // Consider setting session-level timeout: await connection.query(`SET SESSION MAX_EXECUTION_TIME=${config.requestTimeoutMs};`);
    const [rows, fields] = await dbPool.query<mysql.RowDataPacket[]>({
        sql: query,
        timeout: config.requestTimeoutMs // Use timeout from config
    });

    // Convert RowDataPacket[] to a more generic QueryResult if needed,
    // or format directly.
    // For simplicity, we pass the raw rows to the formatting function.
    const results: QueryResult = rows;

    return createSuccessResponse(formatResultsAsText(results, fields.map(f => f.name)));

  } catch (error) {
    // Improve error handling for SQL errors (e.g., syntax errors)
    if (error instanceof Error && 'sqlMessage' in error) {
        log(LogLevel.WARN, `SQL Error: ${error.sqlMessage}`);
        return handleError(error, `executing query: ${error.sqlMessage}`);
    }
    return handleError(error, "executing query");
  }
}

// Export function to close the pool gracefully
export async function closeDbPool(): Promise<void> {
    if (pool) {
        log(LogLevel.INFO, 'Closing MySQL connection pool...');
        try {
            await pool.end();
            log(LogLevel.INFO, 'MySQL connection pool closed.');
            pool = null; // Ensure pool is nulled after closing
        } catch (error) {
            log(LogLevel.ERROR, 'Error closing MySQL connection pool:', error);
            // Decide if we should re-throw or just log
        }
    } else {
        log(LogLevel.INFO, 'MySQL connection pool already closed or not initialized.');
    }
}

// Ensure the pool is closed gracefully on exit
process.on('exit', async () => {
  if (pool) {
    log(LogLevel.INFO, 'Closing MySQL connection pool...');
    await pool.end();
    log(LogLevel.INFO, 'MySQL connection pool closed.');
  }
});
process.on('SIGINT', async () => { process.exit(); }); // Handle Ctrl+C
process.on('SIGTERM', async () => { process.exit(); }); // Handle termination signals 