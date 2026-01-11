#!/usr/bin/env bun
// Standalone script to seed EventBridge with sample events
// This populates the Schema Registry with discovered schemas

import { exampleServices } from '../lib/services';
import { seedEvents, generateSeedEvents } from '../lib/seeding';

const EVENT_BUS_NAME = process.env.EVENT_BUS_NAME ?? 'default';

async function main() {
  console.log('🌱 EventBridge Event Seeding Script');
  console.log('===================================\n');

  console.log(`Event Bus: ${EVENT_BUS_NAME}`);
  console.log(`Services: ${exampleServices.length}`);

  // Generate events first to show what will be seeded
  const events = generateSeedEvents(exampleServices);
  console.log(`Events to seed: ${events.length}\n`);

  console.log('Events by service:');
  for (const service of exampleServices) {
    const serviceEvents = events.filter((e) => e.source === service.name);
    console.log(`  ${service.name}: ${serviceEvents.map((e) => e.detailType).join(', ')}`);
  }
  console.log();

  // Send events to EventBridge
  console.log('Sending events to EventBridge...');
  try {
    const result = await seedEvents(exampleServices, EVENT_BUS_NAME);
    console.log(`\n✅ Success: ${result.successCount} events sent`);
    if (result.failureCount > 0) {
      console.log(`❌ Failed: ${result.failureCount} events`);
    }
  } catch (error) {
    console.error('\n❌ Error sending events:', error);
    process.exit(1);
  }

  console.log('\n🎉 Seeding complete!');
  console.log('Schema Registry should now contain discovered schemas for all event types.');
}

main();
