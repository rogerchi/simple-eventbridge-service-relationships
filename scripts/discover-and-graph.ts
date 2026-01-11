#!/usr/bin/env bun
// Script to discover producers/consumers from AWS and generate the service graph

import { ProducerDiscovery, ConsumerDiscovery } from '../lib/discovery';
import { ServiceGraphGenerator } from '../lib/graph';

const REGISTRY_NAME = process.env.REGISTRY_NAME ?? 'discovered-schemas';
const EVENT_BUS_NAME = process.env.EVENT_BUS_NAME ?? 'service-graph-bus';

async function main() {
  console.log('🔍 EventBridge Service Graph Discovery');
  console.log('=======================================\n');

  console.log(`Registry: ${REGISTRY_NAME}`);
  console.log(`Event Bus: ${EVENT_BUS_NAME}\n`);

  // Discover producers from Schema Registry
  console.log('📥 Discovering producers from Schema Registry...');
  const producerDiscovery = new ProducerDiscovery(REGISTRY_NAME);
  const producers = await producerDiscovery.discover();
  console.log(`   Found ${producers.length} producer records\n`);

  if (producers.length === 0) {
    console.log('⚠️  No schemas found. Make sure you:');
    console.log('   1. Ran the seed-events.ts script');
    console.log('   2. Waited 2-3 minutes for Schema Registry to discover schemas');
    console.log('   3. Have the correct REGISTRY_NAME set\n');
  }

  // Discover consumers from EventBridge Rules
  console.log('📥 Discovering consumers from EventBridge Rules...');
  const consumerDiscovery = new ConsumerDiscovery(EVENT_BUS_NAME);
  const consumers = await consumerDiscovery.discover();
  console.log(`   Found ${consumers.length} consumer records\n`);

  if (consumers.length === 0) {
    console.log('⚠️  No consumers found. Make sure you:');
    console.log('   1. Deployed the CDK stacks');
    console.log('   2. Have the correct EVENT_BUS_NAME set\n');
  }

  // Generate the graph
  console.log('📊 Generating service graph...\n');
  const generator = new ServiceGraphGenerator(producers, consumers);
  const graph = generator.generateGraph();

  console.log('Graph Summary:');
  console.log(`  Nodes: ${graph.nodes.length}`);
  console.log(`  Edges: ${graph.edges.length}\n`);

  console.log('Services:');
  for (const node of graph.nodes) {
    console.log(`  ${node.name}`);
    console.log(`    Produces: ${node.producedEvents.join(', ') || '(none)'}`);
    console.log(`    Consumes: ${node.consumedEvents.join(', ') || '(none)'}`);
  }

  console.log('\n📈 Mermaid Diagram:');
  console.log('-------------------');
  console.log(generator.toMermaid());

  console.log('\n📈 Graphviz DOT:');
  console.log('----------------');
  console.log(generator.toDot());
}

main().catch((error) => {
  console.error('❌ Error:', error.message);
  process.exit(1);
});
