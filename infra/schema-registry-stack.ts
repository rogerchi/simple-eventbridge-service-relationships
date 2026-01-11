import * as cdk from 'aws-cdk-lib';
import * as events from 'aws-cdk-lib/aws-events';
import * as eventschemas from 'aws-cdk-lib/aws-eventschemas';
import type { Construct } from 'constructs';

export interface SchemaDiscovererStackProps extends cdk.StackProps {
  eventBus: events.IEventBus;
}

/**
 * CDK Stack that creates a Schema Discoverer for automatic event schema discovery.
 * Discovered schemas are stored in the built-in "discovered-schemas" registry.
 */
export class SchemaDiscovererStack extends cdk.Stack {
  public readonly discoverer: eventschemas.CfnDiscoverer;

  constructor(scope: Construct, id: string, props: SchemaDiscovererStackProps) {
    super(scope, id, props);

    // Create Schema Discoverer with automatic discovery enabled
    // Discovered schemas go to the built-in "discovered-schemas" registry
    this.discoverer = new eventschemas.CfnDiscoverer(this, 'SchemaDiscoverer', {
      sourceArn: props.eventBus.eventBusArn,
      description: `Schema Discoverer for ${props.eventBus.eventBusName} event bus`,
    });

    // Output the discoverer ID
    new cdk.CfnOutput(this, 'DiscovererId', {
      value: this.discoverer.ref,
      description: 'ID of the Schema Discoverer',
    });
  }
}
