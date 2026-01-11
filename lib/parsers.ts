// Parsing utilities for EventBridge Service Graph

export interface ParsedSchemaName {
  source: string;
  detailType: string;
}

export class SchemaNameParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SchemaNameParseError';
  }
}

/**
 * Parses an EventBridge schema name in the format `{source}@{DetailType}`.
 * 
 * @param schemaName - The schema name to parse (e.g., "order-service@OrderCreated")
 * @returns An object containing the source and detailType components
 * @throws SchemaNameParseError if the schema name is invalid
 * 
 * Edge cases handled:
 * - Missing @ separator: throws error
 * - Multiple @ characters: uses first @ as separator, rest is part of detail-type
 * - Empty source or detail-type: throws error
 */
export function parseSchemaName(schemaName: string): ParsedSchemaName {
  const separatorIndex = schemaName.indexOf('@');
  
  if (separatorIndex === -1) {
    throw new SchemaNameParseError(
      `Invalid schema name "${schemaName}": missing @ separator`
    );
  }
  
  const source = schemaName.substring(0, separatorIndex);
  const detailType = schemaName.substring(separatorIndex + 1);
  
  if (source.length === 0) {
    throw new SchemaNameParseError(
      `Invalid schema name "${schemaName}": empty source component`
    );
  }
  
  if (detailType.length === 0) {
    throw new SchemaNameParseError(
      `Invalid schema name "${schemaName}": empty detail-type component`
    );
  }
  
  return { source, detailType };
}

/**
 * Constructs a schema name from source and detail-type components.
 * 
 * @param source - The event source (service name)
 * @param detailType - The event detail-type
 * @returns The constructed schema name in format `{source}@{DetailType}`
 */
export function constructSchemaName(source: string, detailType: string): string {
  return `${source}@${detailType}`;
}

/**
 * Extracts detail-types from an EventBridge event pattern JSON string.
 * 
 * @param eventPattern - The event pattern JSON string
 * @returns An array of detail-type strings, or empty array if none found
 * 
 * Edge cases handled:
 * - Invalid JSON: returns empty array
 * - Missing detail-type field: returns empty array
 * - detail-type is not an array: attempts to handle single value
 */
export function extractDetailTypes(eventPattern: string): string[] {
  try {
    const pattern = JSON.parse(eventPattern);
    
    if (!pattern || typeof pattern !== 'object') {
      return [];
    }
    
    const detailType = pattern['detail-type'];
    
    if (detailType === undefined || detailType === null) {
      return [];
    }
    
    if (Array.isArray(detailType)) {
      // Filter to only include string values
      return detailType.filter((item): item is string => typeof item === 'string');
    }
    
    // Handle single string value
    if (typeof detailType === 'string') {
      return [detailType];
    }
    
    return [];
  } catch {
    // Invalid JSON - return empty array
    return [];
  }
}
