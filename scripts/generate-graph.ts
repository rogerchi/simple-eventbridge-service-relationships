#!/usr/bin/env bun
// Script to generate the service graph locally from service definitions

import { exampleServices } from '../lib/services';
import { ServiceGraphGenerator } from '../lib/graph';
import type { ProducerRecord, ConsumerRecord } from '../lib/types';

// Convert service definitions to producer/consumer records
// (simulating what we'd get from Schema Registry and EventBridge Rules)
function buildRecordsFromDefinitions() {
  const producers: ProducerRecord[] = [];
  const consumers: ConsumerRecord[] = [];

  for (const service of exampleServices) {
    // Build producer records (what Schema Registry would discover)
    for (const event of service.producedEvents) {
      producers.push({
        source: service.name,
        detailType: event.detailType,
        schemaName: `${service.name}@${event.detailType}`,
      });
    }

    // Build consumer records (what Rule tags would reveal)
    for (const event of service.consumedEvents) {
      consumers.push({
        serviceName: service.name,
        detailType: event.detailType,
        ruleName: `${service.name}-${event.detailType}`,
      });
    }
  }

  return { producers, consumers };
}

function main() {
  console.log('🔍 EventBridge Service Graph Generator');
  console.log('======================================\n');

  const { producers, consumers } = buildRecordsFromDefinitions();

  console.log(`Services: ${exampleServices.length}`);
  console.log(`Producer records: ${producers.length}`);
  console.log(`Consumer records: ${consumers.length}\n`);

  const generator = new ServiceGraphGenerator(producers, consumers);
  const graph = generator.generateGraph();

  console.log('📊 Graph Summary');
  console.log('----------------');
  console.log(`Nodes: ${graph.nodes.length}`);
  console.log(`Edges: ${graph.edges.length}\n`);

  console.log('🔗 Service Nodes:');
  for (const node of graph.nodes) {
    console.log(`  ${node.name}`);
    console.log(`    Produces: ${node.producedEvents.join(', ')}`);
    console.log(`    Consumes: ${node.consumedEvents.join(', ')}`);
  }

  console.log('\n📈 Mermaid Diagram:');
  console.log('-------------------');
  console.log(generator.toMermaid());

  console.log('\n📈 Graphviz DOT:');
  console.log('----------------');
  console.log(generator.toDot());
}

main();
