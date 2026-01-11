// Discovery classes for EventBridge Service Graph
// Queries Schema Registry and EventBridge Rules to discover producers and consumers

import {
  SchemasClient,
  ListSchemasCommand,
  type ListSchemasCommandOutput,
} from '@aws-sdk/client-schemas';
import {
  EventBridgeClient,
  ListRulesCommand,
  ListTagsForResourceCommand,
  type ListRulesCommandOutput,
  type Rule,
} from '@aws-sdk/client-eventbridge';
import { parseSchemaName, extractDetailTypes } from './parsers';
import type { ProducerRecord, ConsumerRecord } from './types';

/**
 * Discovers event producers by querying the Schema Registry.
 * Parses schema names to extract source/detail-type pairs.
 */
export class ProducerDiscovery {
  private readonly client: SchemasClient;
  private readonly registryName: string;

  constructor(registryName: string, client?: SchemasClient) {
    this.registryName = registryName;
    this.client = client ?? new SchemasClient({});
  }

  /**
   * Discovers all producer records from the Schema Registry.
   * Handles pagination automatically.
   * 
   * @returns Array of ProducerRecord containing source, detailType, and schemaName
   */
  async discover(): Promise<ProducerRecord[]> {
    const producers: ProducerRecord[] = [];
    let nextToken: string | undefined;

    do {
      const command = new ListSchemasCommand({
        RegistryName: this.registryName,
        NextToken: nextToken,
      });

      const response: ListSchemasCommandOutput = await this.client.send(command);

      if (response.Schemas) {
        for (const schema of response.Schemas) {
          if (schema.SchemaName) {
            try {
              const parsed = parseSchemaName(schema.SchemaName);
              producers.push({
                source: parsed.source,
                detailType: parsed.detailType,
                schemaName: schema.SchemaName,
              });
            } catch (error) {
              // Log warning and skip invalid schema names
              console.warn(
                `Skipping schema with invalid name: ${schema.SchemaName}`,
                error instanceof Error ? error.message : error
              );
            }
          }
        }
      }

      nextToken = response.NextToken;
    } while (nextToken);

    return producers;
  }
}


const SERVICE_TAG_KEY = 'Service';

/**
 * Discovers event consumers by querying EventBridge Rules.
 * Extracts Service tags and detail-type patterns from rules.
 */
export class ConsumerDiscovery {
  private readonly client: EventBridgeClient;
  private readonly eventBusName: string;

  constructor(eventBusName: string, client?: EventBridgeClient) {
    this.eventBusName = eventBusName;
    this.client = client ?? new EventBridgeClient({});
  }

  /**
   * Discovers all consumer records from EventBridge Rules.
   * Handles pagination automatically.
   * Skips rules without Service tags (with warning).
   * 
   * @returns Array of ConsumerRecord containing serviceName, detailType, and ruleName
   */
  async discover(): Promise<ConsumerRecord[]> {
    const consumers: ConsumerRecord[] = [];
    const rules = await this.listAllRules();

    for (const rule of rules) {
      if (!rule.Name || !rule.Arn) {
        continue;
      }

      const serviceName = await this.getServiceTag(rule.Arn);
      
      if (!serviceName) {
        console.warn(
          `Skipping rule "${rule.Name}": missing Service tag`
        );
        continue;
      }

      const detailTypes = this.extractDetailTypesFromRule(rule);
      
      if (detailTypes.length === 0) {
        console.info(
          `Rule "${rule.Name}" has no detail-type patterns (may match on other fields)`
        );
        continue;
      }

      for (const detailType of detailTypes) {
        consumers.push({
          serviceName,
          detailType,
          ruleName: rule.Name,
        });
      }
    }

    return consumers;
  }

  /**
   * Lists all rules on the event bus, handling pagination.
   */
  private async listAllRules(): Promise<Rule[]> {
    const rules: Rule[] = [];
    let nextToken: string | undefined;

    do {
      const command = new ListRulesCommand({
        EventBusName: this.eventBusName,
        NextToken: nextToken,
      });

      const response: ListRulesCommandOutput = await this.client.send(command);

      if (response.Rules) {
        rules.push(...response.Rules);
      }

      nextToken = response.NextToken;
    } while (nextToken);

    return rules;
  }

  /**
   * Retrieves the Service tag value for a rule.
   * 
   * @param ruleArn - The ARN of the rule
   * @returns The Service tag value, or undefined if not found
   */
  private async getServiceTag(ruleArn: string): Promise<string | undefined> {
    try {
      const command = new ListTagsForResourceCommand({
        ResourceARN: ruleArn,
      });

      const response = await this.client.send(command);

      if (response.Tags) {
        for (const tag of response.Tags) {
          if (tag.Key === SERVICE_TAG_KEY) {
            return tag.Value;
          }
        }
      }

      return undefined;
    } catch (error) {
      console.warn(
        `Failed to get tags for rule ${ruleArn}:`,
        error instanceof Error ? error.message : error
      );
      return undefined;
    }
  }

  /**
   * Extracts detail-types from a rule's event pattern.
   */
  private extractDetailTypesFromRule(rule: Rule): string[] {
    if (!rule.EventPattern) {
      return [];
    }

    return extractDetailTypes(rule.EventPattern);
  }
}
