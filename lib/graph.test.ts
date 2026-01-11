import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { ServiceGraphGenerator } from './graph';
import type { ProducerRecord, ConsumerRecord } from './types';

describe('graph', () => {
  describe('ServiceGraphGenerator', () => {
    it('should create exactly one node per unique service name', () => {
      // Generate service names (kebab-case style)
      const serviceNameArb = fc.stringMatching(/^[a-z][a-z0-9-]{0,20}[a-z0-9]$/).filter(s => s.length >= 2);
      
      // Generate detail-types (PascalCase style)
      const detailTypeArb = fc.stringMatching(/^[A-Z][a-zA-Z0-9]{0,20}$/).filter(s => s.length >= 2);
      
      // Generate producer records
      const producerArb = fc.record({
        source: serviceNameArb,
        detailType: detailTypeArb,
        schemaName: fc.constant('schema'),
      }).map(p => ({ ...p, schemaName: `${p.source}@${p.detailType}` }));
      
      // Generate consumer records
      const consumerArb = fc.record({
        serviceName: serviceNameArb,
        detailType: detailTypeArb,
        ruleName: fc.constant('rule'),
      }).map(c => ({ ...c, ruleName: `${c.serviceName}-${c.detailType}-rule` }));
      
      fc.assert(
        fc.property(
          fc.array(producerArb, { minLength: 0, maxLength: 20 }),
          fc.array(consumerArb, { minLength: 0, maxLength: 20 }),
          (producers: ProducerRecord[], consumers: ConsumerRecord[]) => {
            const generator = new ServiceGraphGenerator(producers, consumers);
            const graph = generator.generateGraph();
            
            // Collect all unique service names from inputs
            const expectedServices = new Set<string>();
            for (const p of producers) {
              expectedServices.add(p.source);
            }
            for (const c of consumers) {
              expectedServices.add(c.serviceName);
            }
            
            // Verify node count matches unique service count
            expect(graph.nodes.length).toBe(expectedServices.size);
            
            // Verify each node ID is unique
            const nodeIds = graph.nodes.map(n => n.id);
            const uniqueNodeIds = new Set(nodeIds);
            expect(uniqueNodeIds.size).toBe(nodeIds.length);
            
            // Verify all expected services have nodes
            for (const serviceName of expectedServices) {
              const node = graph.nodes.find(n => n.id === serviceName);
              expect(node).toBeDefined();
              expect(node?.name).toBe(serviceName);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should create edges for shared detail-types between producer and consumer', () => {
      // Generate service names (kebab-case style)
      const serviceNameArb = fc.stringMatching(/^[a-z][a-z0-9-]{0,20}[a-z0-9]$/).filter(s => s.length >= 2);
      
      // Generate detail-types (PascalCase style)
      const detailTypeArb = fc.stringMatching(/^[A-Z][a-zA-Z0-9]{0,20}$/).filter(s => s.length >= 2);
      
      fc.assert(
        fc.property(
          serviceNameArb,
          serviceNameArb,
          detailTypeArb,
          (producerService: string, consumerService: string, sharedDetailType: string) => {
            // Skip self-loops (same service producing and consuming)
            fc.pre(producerService !== consumerService);
            
            const producers: ProducerRecord[] = [{
              source: producerService,
              detailType: sharedDetailType,
              schemaName: `${producerService}@${sharedDetailType}`,
            }];
            
            const consumers: ConsumerRecord[] = [{
              serviceName: consumerService,
              detailType: sharedDetailType,
              ruleName: `${consumerService}-${sharedDetailType}-rule`,
            }];
            
            const generator = new ServiceGraphGenerator(producers, consumers);
            const graph = generator.generateGraph();
            
            // Verify edge exists from producer to consumer
            const edge = graph.edges.find(
              e => e.from === producerService && e.to === consumerService
            );
            expect(edge).toBeDefined();
            expect(edge?.detailTypes).toContain(sharedDetailType);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should aggregate all shared detail-types into edge labels without duplicates', () => {
      // Generate service names (kebab-case style)
      const serviceNameArb = fc.stringMatching(/^[a-z][a-z0-9-]{0,20}[a-z0-9]$/).filter(s => s.length >= 2);
      
      // Generate detail-types (PascalCase style)
      const detailTypeArb = fc.stringMatching(/^[A-Z][a-zA-Z0-9]{0,20}$/).filter(s => s.length >= 2);
      
      // Generate unique detail-types array
      const detailTypesArb = fc.uniqueArray(detailTypeArb, { minLength: 1, maxLength: 5 });
      
      fc.assert(
        fc.property(
          serviceNameArb,
          serviceNameArb,
          detailTypesArb,
          (producerService: string, consumerService: string, sharedDetailTypes: string[]) => {
            // Skip self-loops
            fc.pre(producerService !== consumerService);
            
            // Create producers for all shared detail-types
            const producers: ProducerRecord[] = sharedDetailTypes.map(dt => ({
              source: producerService,
              detailType: dt,
              schemaName: `${producerService}@${dt}`,
            }));
            
            // Create consumers for all shared detail-types
            const consumers: ConsumerRecord[] = sharedDetailTypes.map(dt => ({
              serviceName: consumerService,
              detailType: dt,
              ruleName: `${consumerService}-${dt}-rule`,
            }));
            
            const generator = new ServiceGraphGenerator(producers, consumers);
            const graph = generator.generateGraph();
            
            // Find the edge between producer and consumer
            const edge = graph.edges.find(
              e => e.from === producerService && e.to === consumerService
            );
            
            // Verify edge exists
            expect(edge).toBeDefined();
            
            // Verify all shared detail-types are in the edge labels
            for (const dt of sharedDetailTypes) {
              expect(edge?.detailTypes).toContain(dt);
            }
            
            // Verify no duplicates in edge labels
            const uniqueLabels = new Set(edge?.detailTypes);
            expect(uniqueLabels.size).toBe(edge?.detailTypes.length);
            
            // Verify edge contains exactly the shared detail-types (no extras)
            expect(edge?.detailTypes.length).toBe(sharedDetailTypes.length);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should generate empty graph for empty inputs', () => {
      const generator = new ServiceGraphGenerator([], []);
      const graph = generator.generateGraph();
      
      expect(graph.nodes).toEqual([]);
      expect(graph.edges).toEqual([]);
    });

    it('should generate nodes for producer-only services', () => {
      const producers: ProducerRecord[] = [
        { source: 'order-service', detailType: 'OrderCreated', schemaName: 'order-service@OrderCreated' },
      ];
      
      const generator = new ServiceGraphGenerator(producers, []);
      const graph = generator.generateGraph();
      
      expect(graph.nodes.length).toBe(1);
      expect(graph.nodes[0]?.id).toBe('order-service');
      expect(graph.nodes[0]?.producedEvents).toContain('OrderCreated');
      expect(graph.nodes[0]?.consumedEvents).toEqual([]);
      expect(graph.edges).toEqual([]);
    });

    it('should generate nodes for consumer-only services', () => {
      const consumers: ConsumerRecord[] = [
        { serviceName: 'payment-service', detailType: 'OrderCreated', ruleName: 'payment-rule' },
      ];
      
      const generator = new ServiceGraphGenerator([], consumers);
      const graph = generator.generateGraph();
      
      expect(graph.nodes.length).toBe(1);
      expect(graph.nodes[0]?.id).toBe('payment-service');
      expect(graph.nodes[0]?.producedEvents).toEqual([]);
      expect(graph.nodes[0]?.consumedEvents).toContain('OrderCreated');
      expect(graph.edges).toEqual([]);
    });

    it('should not create self-loop edges', () => {
      const producers: ProducerRecord[] = [
        { source: 'order-service', detailType: 'OrderCreated', schemaName: 'order-service@OrderCreated' },
      ];
      const consumers: ConsumerRecord[] = [
        { serviceName: 'order-service', detailType: 'OrderCreated', ruleName: 'order-rule' },
      ];
      
      const generator = new ServiceGraphGenerator(producers, consumers);
      const graph = generator.generateGraph();
      
      expect(graph.nodes.length).toBe(1);
      expect(graph.edges.length).toBe(0);
    });

    it('should aggregate multiple detail-types into single edge', () => {
      const producers: ProducerRecord[] = [
        { source: 'order-service', detailType: 'OrderCreated', schemaName: 'order-service@OrderCreated' },
        { source: 'order-service', detailType: 'OrderUpdated', schemaName: 'order-service@OrderUpdated' },
      ];
      const consumers: ConsumerRecord[] = [
        { serviceName: 'payment-service', detailType: 'OrderCreated', ruleName: 'payment-rule-1' },
        { serviceName: 'payment-service', detailType: 'OrderUpdated', ruleName: 'payment-rule-2' },
      ];
      
      const generator = new ServiceGraphGenerator(producers, consumers);
      const graph = generator.generateGraph();
      
      expect(graph.edges.length).toBe(1);
      expect(graph.edges[0]?.from).toBe('order-service');
      expect(graph.edges[0]?.to).toBe('payment-service');
      expect(graph.edges[0]?.detailTypes).toContain('OrderCreated');
      expect(graph.edges[0]?.detailTypes).toContain('OrderUpdated');
    });
  });

  describe('toMermaid', () => {
    it('should generate valid Mermaid diagram', () => {
      const producers: ProducerRecord[] = [
        { source: 'order-service', detailType: 'OrderCreated', schemaName: 'order-service@OrderCreated' },
      ];
      const consumers: ConsumerRecord[] = [
        { serviceName: 'payment-service', detailType: 'OrderCreated', ruleName: 'payment-rule' },
      ];
      
      const generator = new ServiceGraphGenerator(producers, consumers);
      const mermaid = generator.toMermaid();
      
      expect(mermaid).toContain('graph LR');
      expect(mermaid).toContain('order_service["order-service"]');
      expect(mermaid).toContain('payment_service["payment-service"]');
      expect(mermaid).toContain('order_service -->|"OrderCreated"| payment_service');
    });
  });

  describe('toDot', () => {
    it('should generate valid DOT format', () => {
      const producers: ProducerRecord[] = [
        { source: 'order-service', detailType: 'OrderCreated', schemaName: 'order-service@OrderCreated' },
      ];
      const consumers: ConsumerRecord[] = [
        { serviceName: 'payment-service', detailType: 'OrderCreated', ruleName: 'payment-rule' },
      ];
      
      const generator = new ServiceGraphGenerator(producers, consumers);
      const dot = generator.toDot();
      
      expect(dot).toContain('digraph ServiceGraph {');
      expect(dot).toContain('rankdir=LR;');
      expect(dot).toContain('order_service [label="order-service"];');
      expect(dot).toContain('payment_service [label="payment-service"];');
      expect(dot).toContain('order_service -> payment_service [label="OrderCreated"];');
      expect(dot).toContain('}');
    });
  });
});
