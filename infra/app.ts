#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import * as events from 'aws-cdk-lib/aws-events';
import { SchemaDiscovererStack } from './schema-registry-stack';
import { ServiceStack } from './service-stack';
import { exampleServices } from '../lib/services';

const app = new cdk.App();

// Configuration
const eventBusName = 'service-graph-bus';

// Create a shared event bus stack
const eventBusStack = new cdk.Stack(app, 'EventBusStack', {
  description: 'Shared EventBridge event bus for all services',
});

const eventBus = new events.EventBus(eventBusStack, 'ServiceGraphBus', {
  eventBusName,
});

new cdk.CfnOutput(eventBusStack, 'EventBusName', {
  value: eventBus.eventBusName,
  description: 'Name of the shared event bus',
});

new cdk.CfnOutput(eventBusStack, 'EventBusArn', {
  value: eventBus.eventBusArn,
  description: 'ARN of the shared event bus',
});

// Create the Schema Discoverer stack
// Discovered schemas go to the built-in "discovered-schemas" registry
new SchemaDiscovererStack(app, 'SchemaDiscovererStack', {
  eventBus,
  description: 'Schema Discoverer for EventBridge Service Graph',
});

// Create ServiceStacks for all example services
for (const serviceDefinition of exampleServices) {
  const stackName = `${serviceDefinition.name.split('-').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join('')}Stack`;
  
  new ServiceStack(app, stackName, {
    serviceDefinition,
    eventBus,
    description: `EventBridge Rules for ${serviceDefinition.name}`,
  });
}

app.synth();
