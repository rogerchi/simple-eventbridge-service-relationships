import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  parseSchemaName,
  constructSchemaName,
  extractDetailTypes,
  SchemaNameParseError,
} from './parsers';

describe('parsers', () => {
  describe('parseSchemaName', () => {
    it('should round-trip schema name parsing and construction', () => {
      // Generate valid source strings (non-empty, no @ character)
      const sourceArb = fc
        .string({ minLength: 1, maxLength: 50 })
        .filter((s: string) => !s.includes('@') && s.length > 0);
      
      // Generate valid detail-type strings (non-empty)
      const detailTypeArb = fc.string({ minLength: 1, maxLength: 50 });
      
      fc.assert(
        fc.property(sourceArb, detailTypeArb, (source: string, detailType: string) => {
          // Construct a schema name
          const schemaName = constructSchemaName(source, detailType);
          
          // Parse it back
          const parsed = parseSchemaName(schemaName);
          
          // Verify round-trip: source should match exactly
          expect(parsed.source).toBe(source);
          
          // Verify round-trip: detail-type should match exactly
          expect(parsed.detailType).toBe(detailType);
          
          // Verify reconstruction produces original
          const reconstructed = constructSchemaName(parsed.source, parsed.detailType);
          expect(reconstructed).toBe(schemaName);
        }),
        { numRuns: 100 }
      );
    });

    it('should parse a simple schema name', () => {
      const result = parseSchemaName('order-service@OrderCreated');
      expect(result.source).toBe('order-service');
      expect(result.detailType).toBe('OrderCreated');
    });

    it('should handle multiple @ characters by using first as separator', () => {
      const result = parseSchemaName('service@Event@WithAt');
      expect(result.source).toBe('service');
      expect(result.detailType).toBe('Event@WithAt');
    });

    it('should throw error for missing @ separator', () => {
      expect(() => parseSchemaName('invalid-schema-name')).toThrow(SchemaNameParseError);
      expect(() => parseSchemaName('invalid-schema-name')).toThrow('missing @ separator');
    });

    it('should throw error for empty source', () => {
      expect(() => parseSchemaName('@DetailType')).toThrow(SchemaNameParseError);
      expect(() => parseSchemaName('@DetailType')).toThrow('empty source component');
    });

    it('should throw error for empty detail-type', () => {
      expect(() => parseSchemaName('source@')).toThrow(SchemaNameParseError);
      expect(() => parseSchemaName('source@')).toThrow('empty detail-type component');
    });
  });

  describe('extractDetailTypes', () => {
    it('should extract detail-types from event pattern JSON', () => {
      // Generate arrays of non-empty strings for detail-types
      const detailTypesArb = fc.array(
        fc.string({ minLength: 1, maxLength: 30 }),
        { minLength: 1, maxLength: 10 }
      );
      
      fc.assert(
        fc.property(detailTypesArb, (detailTypes) => {
          // Construct a valid event pattern
          const eventPattern = JSON.stringify({ 'detail-type': detailTypes });
          
          // Extract detail-types
          const extracted = extractDetailTypes(eventPattern);
          
          // Verify extraction matches input exactly
          expect(extracted).toEqual(detailTypes);
        }),
        { numRuns: 100 }
      );
    });

    it('should extract detail-types from valid event pattern', () => {
      const pattern = JSON.stringify({ 'detail-type': ['OrderCreated', 'OrderUpdated'] });
      const result = extractDetailTypes(pattern);
      expect(result).toEqual(['OrderCreated', 'OrderUpdated']);
    });

    it('should return empty array for invalid JSON', () => {
      const result = extractDetailTypes('not valid json');
      expect(result).toEqual([]);
    });

    it('should return empty array for missing detail-type field', () => {
      const pattern = JSON.stringify({ source: ['my-service'] });
      const result = extractDetailTypes(pattern);
      expect(result).toEqual([]);
    });

    it('should handle single string value for detail-type', () => {
      const pattern = JSON.stringify({ 'detail-type': 'SingleEvent' });
      const result = extractDetailTypes(pattern);
      expect(result).toEqual(['SingleEvent']);
    });

    it('should filter out non-string values from detail-type array', () => {
      const pattern = JSON.stringify({ 'detail-type': ['ValidEvent', 123, null, 'AnotherEvent'] });
      const result = extractDetailTypes(pattern);
      expect(result).toEqual(['ValidEvent', 'AnotherEvent']);
    });

    it('should return empty array for null detail-type', () => {
      const pattern = JSON.stringify({ 'detail-type': null });
      const result = extractDetailTypes(pattern);
      expect(result).toEqual([]);
    });
  });
});
