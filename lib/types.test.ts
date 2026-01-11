import { describe, it, expect } from 'vitest';
import type { ServiceDefinition } from './types';

describe('types', () => {
  it('should allow creating a valid ServiceDefinition', () => {
    const service: ServiceDefinition = {
      name: 'test-service',
      producedEvents: [{ detailType: 'TestEvent' }],
      consumedEvents: [{ detailType: 'OtherEvent' }],
    };

    expect(service.name).toBe('test-service');
    expect(service.producedEvents).toHaveLength(1);
    expect(service.consumedEvents).toHaveLength(1);
  });
});
