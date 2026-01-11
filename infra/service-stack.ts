import * as cdk from 'aws-cdk-lib';
import * as events from 'aws-cdk-lib/aws-events';
import type { Construct } from 'constructs';
import type { ServiceDefinition } from '../lib/types';

export interface ServiceStackProps extends cdk.StackProps {
  /**
   * The service definition containing produced and consumed events.
   */
  serviceDefinition: ServiceDefinition;

  /**
   * The shared event bus for all services.
   */
  eventBus: events.IEventBus;
}

/**
 * CDK Stack representing a single service with its event consumers.
 * Creates EventBridge Rules for each consumed event with the Service tag.
 */
export class ServiceStack extends cdk.Stack {
  public readonly rules: events.Rule[] = [];

  constructor(scope: Construct, id: string, props: ServiceStackProps) {
    super(scope, id, props);

    const { serviceDefinition, eventBus } = props;

    // Apply Service tag at stack level - propagates to all rules
    cdk.Tags.of(this).add('Service', serviceDefinition.name);

    // Create a Rule for each consumed event
    for (const consumedEvent of serviceDefinition.consumedEvents) {
      const rule = new events.Rule(this, `Rule-${consumedEvent.detailType}`, {
        ruleName: `${serviceDefinition.name}-${consumedEvent.detailType}`,
        eventBus,
        eventPattern: {
          detailType: [consumedEvent.detailType],
        },
      });

      this.rules.push(rule);
    }

    // Output the service name and number of rules
    new cdk.CfnOutput(this, 'ServiceName', {
      value: serviceDefinition.name,
      description: 'Name of the service',
    });

    new cdk.CfnOutput(this, 'RuleCount', {
      value: this.rules.length.toString(),
      description: 'Number of event consumer rules',
    });
  }
}
