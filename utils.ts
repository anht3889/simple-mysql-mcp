// Utility functions for handling MCP tool requests and formatting MySQL results

import { LogLevel, log } from './config.js';
import { ToolResponse, ColumnDescription, QueryResult } from './types.js'; // Added QueryResult
import { FieldPacket } from 'mysql2'; // Import FieldPacket for column names

/**
 * Normalize a tool name by removing prefixes (can be simplified if only mysql prefix)
 */
export function normalizeToolName(name: string): string {
  const prefix = 'mcp_mysql_';
  if (name.startsWith(prefix)) {
    return name.substring(prefix.length);
  }
  return name;
}

/**
 * Extract parameters from request - Keep this generic or adapt if needed
 * This seems overly complex for the simple MySQL server, but might be useful if 
 * the MCP client sends parameters in various ways.
 */
export function extractParameters(request: any): Record<string, any> {
  const input: Record<string, any> = {};
  // Simplified: Assume parameters are directly under request.params
  if (request && request.params && typeof request.params === 'object') {
      return request.params;
  }
  log(LogLevel.WARN, "Could not extract parameters from request:", request);
  return input; // Return empty if no params found
}

/**
 * Create a success response formatted for MCP SDK v1.8.0
 */
export function createSuccessResponse(textData: string) {
  // For this server, we only return text content.
  return {
    content: [{ type: "text", text: textData }]
  };
}

/**
 * Create an error response formatted for MCP SDK v1.8.0
 */
export function createErrorResponse(message: string) {
  return {
    isError: true,
    content: [{ type: "text", text: message }]
  };
}

/**
 * Handle errors consistently, returning SDK v1.8.0 compatible structure
 */
export function handleError(error: unknown, context: string) {
  let errorMessage = `An error occurred while ${context}`;

  log(LogLevel.ERROR, `Error in ${context}:`, error);

  if (error instanceof Error) {
    errorMessage = `Error ${context}: ${error.message}`;
    if ('sqlMessage' in error) {
      errorMessage += ` (Details: ${error.sqlMessage})`;
    }
  } else if (typeof error === 'string') {
    errorMessage = `Error ${context}: ${error}`;
  } else {
    try {
        errorMessage = `Unknown error ${context}: ${JSON.stringify(error)}`;
    } catch { 
        errorMessage = `Unknown error ${context}: Could not stringify error object.`;
    }
  }

  return createErrorResponse(errorMessage);
}

/**
 * Formats MySQL query results (array of objects) into a markdown table string.
 */
export function formatResultsAsText(results: QueryResult, columnNames?: string[]): string {
  if (!Array.isArray(results) || results.length === 0) {
    return "Query returned no results.";
  }

  // Determine column headers
  const headers = columnNames || Object.keys(results[0]);
  if (headers.length === 0) {
    return "Query returned results with no columns.";
  }

  // Create header row for markdown table
  const headerRow = `| ${headers.join(' | ')} |`;
  const separatorRow = `| ${headers.map(() => '---').join(' | ')} |`;

  // Create data rows
  const dataRows = results.map(row => {
    const values = headers.map(header => {
        // Handle null/undefined values and stringify others
        const value = row[header];
        if (value === null || value === undefined) return 'NULL';
        if (typeof value === 'string') return value.replace(/\|/g, '\\|'); // Escape pipe characters
        try {
            return JSON.stringify(value);
        } catch { 
            return String(value);
        }
    });
    return `| ${values.join(' | ')} |`;
  });

  return [headerRow, separatorRow, ...dataRows].join('\n');
}

/**
 * Formats MySQL table schema (array of ColumnDescription) into a markdown table string.
 */
export function formatSchemaAsText(schema: ColumnDescription[], tableName: string): string {
  if (!Array.isArray(schema) || schema.length === 0) {
    return `Could not retrieve schema for table \`${tableName}\`.`;
  }

  const headers = ['Field', 'Type', 'Null', 'Key', 'Default', 'Extra'];
  const headerRow = `| ${headers.join(' | ')} |`;
  const separatorRow = `| ${headers.map(() => '---').join(' | ')} |`;

  const dataRows = schema.map(col => {
    const values = headers.map(header => {
      const value = col[header as keyof ColumnDescription]; // Type assertion
      if (value === null || value === undefined) return ''
      return String(value).replace(/\|/g, '\\|'); // Escape pipe characters
    });
    return `| ${values.join(' | ')} |`;
  });

  return `Schema for table \`${tableName}\`:\n\n${[headerRow, separatorRow, ...dataRows].join('\n')}`;
}

// /**
//  * Format a scenario definition by removing 'call' from steps
//  */
// export function formatScenarioDefinition(definition: string): string {
//   if (!definition) return '';
  
//   const lines = definition.split('\n');
//   const formattedLines = lines.map(line => {
//     // Keep first and last line unchanged
//     if (line.trim().startsWith('scenario') || line.trim() === 'end') {
//       return line;
//     }
    
//     // Remove 'call' from steps
//     return line.replace(/call\s+(given|when|then|and)\s+/, '$1 ');
//   });
  
//   return formattedLines.join('\n');
// }

// /**
//  * Extract steps from a scenario definition
//  */
// export function extractScenarioSteps(definition: string): Array<{type: string, text: string}> {
//   if (!definition) return [];
  
//   const lines = definition.split('\n');
//   const steps: Array<{type: string, text: string}> = [];
  
//   for (let line of lines) {
//     line = line.trim();
    
//     // Skip scenario declaration and end line
//     if (line.startsWith('scenario') || line === 'end') {
//       continue;
//     }
    
//     // Extract step type and text using regex
//     const match = line.match(/(?:call\s+)?(given|when|then|and)\s+'([^']+)'/i);
//     if (match) {
//       steps.push({
//         type: match[1].toLowerCase(), // normalize to lowercase
//         text: match[2]
//       });
//     }
//   }
  
//   return steps;
// }

// /**
//  * Extract scenario name from definition
//  */
// export function extractScenarioName(definition: string): string {
//   if (!definition) return '';
  
//   const match = definition.match(/scenario\s+'([^']+)'/i);
//   return match ? match[1] : '';
// }

// /**
//  * Convert a scenario to a structure with name and steps
//  */
// export function scenarioToStructured(definition: string): {name: string, steps: Array<{type: string, text: string}>} {
//   return {
//     name: extractScenarioName(definition),
//     steps: extractScenarioSteps(definition)
//   };
// }

// /**
//  * Convert structured steps to a scenario definition
//  */
// export function stepsToScenarioDefinition(name: string, steps: Array<{type: string, text: string}>): string {
//   let definition = `scenario '${name}' do\n`;
  
//   // Add each step with call prefix
//   steps.forEach(step => {
//     definition += `  call ${step.type} '${step.text}'\n`;
//   });
  
//   // Close the scenario definition
//   definition += 'end\n';
  
//   return definition;
// } 