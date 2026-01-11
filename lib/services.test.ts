import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { exampleServices } from './services';

describe('services', () => {
  describe('example service definitions', () => {
    it('should have exactly 3 produced events per service', () => {
      // Use fast-check to select any service from the example services
      const serviceArb = fc.constantFrom(...exampleServices);

      fc.assert(
        fc.property(serviceArb, (service) => {
          // Each service should have exactly 3 produced events
          expect(service.producedEvents).toHaveLength(3);
        }),
        { numRuns: 100 }
      );
    });

    it('should have at least 2 consumed events per service', () => {
      // Use fast-check to select any service from the example services
      const serviceArb = fc.constantFrom(...exampleServices);

      fc.assert(
        fc.property(serviceArb, (service) => {
          // Each service should have at least 2 consumed events
          expect(service.consumedEvents.length).toBeGreaterThanOrEqual(2);
        }),
        { numRuns: 100 }
      );
    });

    it('should have exactly 5 example services', () => {
      expect(exampleServices).toHaveLength(5);
    });

    it('should have unique service names', () => {
      const names = exampleServices.map((s) => s.name);
      const uniqueNames = new Set(names);
      expect(uniqueNames.size).toBe(names.length);
    });

    it('should have unique detail-types within each service produced events', () => {
      for (const service of exampleServices) {
        const detailTypes = service.producedEvents.map((e) => e.detailType);
        const uniqueDetailTypes = new Set(detailTypes);
        expect(uniqueDetailTypes.size).toBe(detailTypes.length);
      }
    });
  });
});
