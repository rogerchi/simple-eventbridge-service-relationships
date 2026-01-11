import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  generateSeedEvents,
  validateSeedCoverage,
  validateSeedSources,
  getSeedDetailTypes,
} from './seeding';
import { exampleServices } from './services';
import type { ServiceDefinition, EventDefinition, ConsumedEventDefinition } from './types';

describe('seeding', () => {
  it('should generate seed events covering all produced detail-types', () => {
    // Arbitrary for generating service definitions
    const detailTypeArb = fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0);
    const serviceNameArb = fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0);

    const eventDefArb: fc.Arbitrary<EventDefinition> = detailTypeArb.map((detailType) => ({
      detailType,
    }));

    const consumedEventDefArb: fc.Arbitrary<ConsumedEventDefinition> = detailTypeArb.map(
      (detailType) => ({
        detailType,
      })
    );

    const serviceDefArb: fc.Arbitrary<ServiceDefinition> = fc.record({
      name: serviceNameArb,
      producedEvents: fc.array(eventDefArb, { minLength: 1, maxLength: 5 }),
      consumedEvents: fc.array(consumedEventDefArb, { minLength: 0, maxLength: 5 }),
    });

    const servicesArb = fc.array(serviceDefArb, { minLength: 1, maxLength: 10 });

    fc.assert(
      fc.property(servicesArb, (services) => {
        // Generate seed events
        const events = generateSeedEvents(services);

        // Every produced detail-type should have at least one seed event
        const coverageResult = validateSeedCoverage(services, events);
        expect(coverageResult.valid).toBe(true);
        expect(coverageResult.missing).toEqual([]);

        // Every seed event should have a valid source
        const sourceResult = validateSeedSources(services, events);
        expect(sourceResult.valid).toBe(true);
        expect(sourceResult.invalid).toEqual([]);
      }),
      { numRuns: 100 }
    );
  });

  describe('generateSeedEvents', () => {
    it('should generate events for all produced detail-types in example services', () => {
      const events = generateSeedEvents(exampleServices);

      // Should have 15 events (5 services × 3 produced events each)
      expect(events.length).toBe(15);

      // Validate coverage
      const coverageResult = validateSeedCoverage(exampleServices, events);
      expect(coverageResult.valid).toBe(true);
    });

    it('should include correct source for each event', () => {
      const events = generateSeedEvents(exampleServices);

      const sourceResult = validateSeedSources(exampleServices, events);
      expect(sourceResult.valid).toBe(true);
    });

    it('should return empty array for empty services', () => {
      const events = generateSeedEvents([]);
      expect(events).toEqual([]);
    });
  });

  describe('getSeedDetailTypes', () => {
    it('should return all unique produced detail-types', () => {
      const detailTypes = getSeedDetailTypes(exampleServices);

      // Should have 15 unique detail-types (5 services × 3 each, all unique)
      expect(detailTypes.size).toBe(15);

      // Check some expected detail-types
      expect(detailTypes.has('OrderCreated')).toBe(true);
      expect(detailTypes.has('PaymentCompleted')).toBe(true);
      expect(detailTypes.has('ShipmentDispatched')).toBe(true);
    });
  });

  describe('validateSeedCoverage', () => {
    it('should return valid for complete coverage', () => {
      const events = generateSeedEvents(exampleServices);
      const result = validateSeedCoverage(exampleServices, events);

      expect(result.valid).toBe(true);
      expect(result.missing).toEqual([]);
    });

    it('should return invalid with missing detail-types', () => {
      const events = generateSeedEvents(exampleServices).slice(0, 5); // Only first 5 events
      const result = validateSeedCoverage(exampleServices, events);

      expect(result.valid).toBe(false);
      expect(result.missing.length).toBeGreaterThan(0);
    });
  });

  describe('validateSeedSources', () => {
    it('should return valid for correct sources', () => {
      const events = generateSeedEvents(exampleServices);
      const result = validateSeedSources(exampleServices, events);

      expect(result.valid).toBe(true);
      expect(result.invalid).toEqual([]);
    });

    it('should return invalid for incorrect source', () => {
      const events = [
        {
          source: 'wrong-service',
          detailType: 'OrderCreated',
          detail: {},
        },
      ];
      const result = validateSeedSources(exampleServices, events);

      expect(result.valid).toBe(false);
      expect(result.invalid.length).toBe(1);
    });
  });
});
