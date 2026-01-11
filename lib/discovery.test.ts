import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ProducerDiscovery, ConsumerDiscovery } from './discovery';
import type { SchemasClient } from '@aws-sdk/client-schemas';
import type { EventBridgeClient } from '@aws-sdk/client-eventbridge';

describe('discovery', () => {
  describe('ProducerDiscovery', () => {
    it('should discover producers from schema registry', async () => {
      const mockClient = {
        send: vi.fn().mockResolvedValue({
          Schemas: [
            { SchemaName: 'order-service@OrderCreated' },
            { SchemaName: 'payment-service@PaymentCompleted' },
          ],
          NextToken: undefined,
        }),
      } as unknown as SchemasClient;

      const discovery = new ProducerDiscovery('discovered-schemas', mockClient);
      const producers = await discovery.discover();

      expect(producers).toHaveLength(2);
      expect(producers[0]).toEqual({
        source: 'order-service',
        detailType: 'OrderCreated',
        schemaName: 'order-service@OrderCreated',
      });
      expect(producers[1]).toEqual({
        source: 'payment-service',
        detailType: 'PaymentCompleted',
        schemaName: 'payment-service@PaymentCompleted',
      });
    });

    it('should handle pagination', async () => {
      const mockClient = {
        send: vi
          .fn()
          .mockResolvedValueOnce({
            Schemas: [{ SchemaName: 'service-a@EventA' }],
            NextToken: 'token1',
          })
          .mockResolvedValueOnce({
            Schemas: [{ SchemaName: 'service-b@EventB' }],
            NextToken: undefined,
          }),
      } as unknown as SchemasClient;

      const discovery = new ProducerDiscovery('discovered-schemas', mockClient);
      const producers = await discovery.discover();

      expect(producers).toHaveLength(2);
      expect(mockClient.send).toHaveBeenCalledTimes(2);
    });

    it('should skip invalid schema names with warning', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      
      const mockClient = {
        send: vi.fn().mockResolvedValue({
          Schemas: [
            { SchemaName: 'valid-service@ValidEvent' },
            { SchemaName: 'invalid-no-separator' },
            { SchemaName: 'another-service@AnotherEvent' },
          ],
          NextToken: undefined,
        }),
      } as unknown as SchemasClient;

      const discovery = new ProducerDiscovery('discovered-schemas', mockClient);
      const producers = await discovery.discover();

      expect(producers).toHaveLength(2);
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('Skipping schema with invalid name'),
        expect.any(String)
      );
      
      warnSpy.mockRestore();
    });

    it('should handle empty schema list', async () => {
      const mockClient = {
        send: vi.fn().mockResolvedValue({
          Schemas: [],
          NextToken: undefined,
        }),
      } as unknown as SchemasClient;

      const discovery = new ProducerDiscovery('discovered-schemas', mockClient);
      const producers = await discovery.discover();

      expect(producers).toHaveLength(0);
    });
  });

  describe('ConsumerDiscovery', () => {
    let mockClient: EventBridgeClient;
    let listRulesSpy: ReturnType<typeof vi.fn> & ((...args: unknown[]) => unknown);
    let listTagsSpy: ReturnType<typeof vi.fn> & ((...args: unknown[]) => unknown);

    beforeEach(() => {
      listRulesSpy = vi.fn() as ReturnType<typeof vi.fn> & ((...args: unknown[]) => unknown);
      listTagsSpy = vi.fn() as ReturnType<typeof vi.fn> & ((...args: unknown[]) => unknown);
      
      mockClient = {
        send: vi.fn().mockImplementation((command) => {
          if (command.constructor.name === 'ListRulesCommand') {
            return (listRulesSpy as () => unknown)();
          }
          if (command.constructor.name === 'ListTagsForResourceCommand') {
            return (listTagsSpy as (arn: string) => unknown)(command.input.ResourceARN);
          }
          throw new Error(`Unexpected command: ${command.constructor.name}`);
        }),
      } as unknown as EventBridgeClient;
    });

    it('should discover consumers from rules with Service tags', async () => {
      listRulesSpy.mockResolvedValue({
        Rules: [
          {
            Name: 'order-service-payment-rule',
            Arn: 'arn:aws:events:us-east-1:123456789:rule/order-service-payment-rule',
            EventPattern: JSON.stringify({ 'detail-type': ['PaymentCompleted'] }),
          },
        ],
        NextToken: undefined,
      });

      listTagsSpy.mockResolvedValue({
        Tags: [{ Key: 'Service', Value: 'order-service' }],
      });

      const discovery = new ConsumerDiscovery('default', mockClient);
      const consumers = await discovery.discover();

      expect(consumers).toHaveLength(1);
      expect(consumers[0]).toEqual({
        serviceName: 'order-service',
        detailType: 'PaymentCompleted',
        ruleName: 'order-service-payment-rule',
      });
    });

    it('should handle multiple detail-types in one rule', async () => {
      listRulesSpy.mockResolvedValue({
        Rules: [
          {
            Name: 'inventory-rule',
            Arn: 'arn:aws:events:us-east-1:123456789:rule/inventory-rule',
            EventPattern: JSON.stringify({ 
              'detail-type': ['OrderCreated', 'OrderCancelled', 'PaymentFailed'] 
            }),
          },
        ],
        NextToken: undefined,
      });

      listTagsSpy.mockResolvedValue({
        Tags: [{ Key: 'Service', Value: 'inventory-service' }],
      });

      const discovery = new ConsumerDiscovery('default', mockClient);
      const consumers = await discovery.discover();

      expect(consumers).toHaveLength(3);
      expect(consumers.map(c => c.detailType)).toEqual([
        'OrderCreated',
        'OrderCancelled',
        'PaymentFailed',
      ]);
    });

    it('should skip rules without Service tag', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      listRulesSpy.mockResolvedValue({
        Rules: [
          {
            Name: 'untagged-rule',
            Arn: 'arn:aws:events:us-east-1:123456789:rule/untagged-rule',
            EventPattern: JSON.stringify({ 'detail-type': ['SomeEvent'] }),
          },
        ],
        NextToken: undefined,
      });

      listTagsSpy.mockResolvedValue({
        Tags: [{ Key: 'Environment', Value: 'prod' }],
      });

      const discovery = new ConsumerDiscovery('default', mockClient);
      const consumers = await discovery.discover();

      expect(consumers).toHaveLength(0);
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('missing Service tag')
      );

      warnSpy.mockRestore();
    });

    it('should handle pagination for rules', async () => {
      listRulesSpy
        .mockResolvedValueOnce({
          Rules: [
            {
              Name: 'rule-1',
              Arn: 'arn:aws:events:us-east-1:123456789:rule/rule-1',
              EventPattern: JSON.stringify({ 'detail-type': ['Event1'] }),
            },
          ],
          NextToken: 'token1',
        })
        .mockResolvedValueOnce({
          Rules: [
            {
              Name: 'rule-2',
              Arn: 'arn:aws:events:us-east-1:123456789:rule/rule-2',
              EventPattern: JSON.stringify({ 'detail-type': ['Event2'] }),
            },
          ],
          NextToken: undefined,
        });

      listTagsSpy.mockResolvedValue({
        Tags: [{ Key: 'Service', Value: 'test-service' }],
      });

      const discovery = new ConsumerDiscovery('default', mockClient);
      const consumers = await discovery.discover();

      expect(consumers).toHaveLength(2);
      expect(listRulesSpy).toHaveBeenCalledTimes(2);
    });

    it('should skip rules without event pattern', async () => {
      const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

      listRulesSpy.mockResolvedValue({
        Rules: [
          {
            Name: 'no-pattern-rule',
            Arn: 'arn:aws:events:us-east-1:123456789:rule/no-pattern-rule',
            EventPattern: undefined,
          },
        ],
        NextToken: undefined,
      });

      listTagsSpy.mockResolvedValue({
        Tags: [{ Key: 'Service', Value: 'some-service' }],
      });

      const discovery = new ConsumerDiscovery('default', mockClient);
      const consumers = await discovery.discover();

      expect(consumers).toHaveLength(0);

      infoSpy.mockRestore();
    });

    it('should handle empty rules list', async () => {
      listRulesSpy.mockResolvedValue({
        Rules: [],
        NextToken: undefined,
      });

      const discovery = new ConsumerDiscovery('default', mockClient);
      const consumers = await discovery.discover();

      expect(consumers).toHaveLength(0);
    });
  });
});
