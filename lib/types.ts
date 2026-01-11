// Core type definitions for EventBridge Service Graph

export interface ServiceDefinition {
  name: string;
  producedEvents: EventDefinition[];
  consumedEvents: ConsumedEventDefinition[];
}

export interface EventDefinition {
  detailType: string;
  schema?: Record<string, unknown>;
}

export interface ConsumedEventDefinition {
  detailType: string;
  targetArn?: string;
}

export interface ProducerRecord {
  source: string;
  detailType: string;
  schemaName: string;
}

export interface ConsumerRecord {
  serviceName: string;
  detailType: string;
  ruleName: string;
}

export interface ServiceNode {
  id: string;
  name: string;
  producedEvents: string[];
  consumedEvents: string[];
}

export interface ServiceEdge {
  from: string;
  to: string;
  detailTypes: string[];
  direction: 'produces' | 'consumes' | 'bidirectional';
}

export interface ServiceGraph {
  nodes: ServiceNode[];
  edges: ServiceEdge[];
}
