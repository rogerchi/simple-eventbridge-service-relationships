// Event seeding utilities for EventBridge Service Graph
// Generates events for all detail-types from service definitions

import {
  EventBridgeClient,
  PutEventsCommand,
  type PutEventsRequestEntry,
} from '@aws-sdk/client-eventbridge';
import type { ServiceDefinition } from './types';

export interface SeedEvent {
  source: string;
  detailType: string;
  detail: Record<string, unknown>;
}

export interface SeedingResult {
  successCount: number;
  failureCount: number;
  events: SeedEvent[];
}

/**
 * Generates seed events for all detail-types produced by the given services.
 * Each produced event type gets exactly one seed event with the correct source.
 */
export function generateSeedEvents(services: ServiceDefinition[]): SeedEvent[] {
  const events: SeedEvent[] = [];

  for (const service of services) {
    for (const producedEvent of service.producedEvents) {
      events.push({
        source: service.name,
        detailType: producedEvent.detailType,
        detail: {
          timestamp: new Date().toISOString(),
          seeded: true,
          serviceName: service.name,
        },
      });
    }
  }

  return events;
}

/**
 * Sends seed events to EventBridge.
 * Events are batched in groups of 10 (EventBridge limit per PutEvents call).
 */
export async function sendSeedEvents(
  events: SeedEvent[],
  eventBusName: string,
  client?: EventBridgeClient
): Promise<SeedingResult> {
  const ebClient = client ?? new EventBridgeClient({});
  let successCount = 0;
  let failureCount = 0;

  // Batch events in groups of 10 (EventBridge limit)
  const batchSize = 10;
  for (let i = 0; i < events.length; i += batchSize) {
    const batch = events.slice(i, i + batchSize);
    const entries: PutEventsRequestEntry[] = batch.map((event) => ({
      Source: event.source,
      DetailType: event.detailType,
      Detail: JSON.stringify(event.detail),
      EventBusName: eventBusName,
    }));

    const command = new PutEventsCommand({ Entries: entries });
    const response = await ebClient.send(command);

    successCount += (response.Entries?.filter((e) => !e.ErrorCode).length ?? 0);
    failureCount += (response.FailedEntryCount ?? 0);
  }

  return { successCount, failureCount, events };
}

/**
 * Seeds all events for the given services to EventBridge.
 * Combines event generation and sending.
 */
export async function seedEvents(
  services: ServiceDefinition[],
  eventBusName: string,
  client?: EventBridgeClient
): Promise<SeedingResult> {
  const events = generateSeedEvents(services);
  return sendSeedEvents(events, eventBusName, client);
}

/**
 * Gets all unique detail-types that would be seeded for the given services.
 */
export function getSeedDetailTypes(services: ServiceDefinition[]): Set<string> {
  const detailTypes = new Set<string>();
  for (const service of services) {
    for (const producedEvent of service.producedEvents) {
      detailTypes.add(producedEvent.detailType);
    }
  }
  return detailTypes;
}

/**
 * Validates that seed events cover all produced detail-types.
 * Returns true if every produced detail-type has at least one seed event.
 */
export function validateSeedCoverage(
  services: ServiceDefinition[],
  events: SeedEvent[]
): { valid: boolean; missing: string[] } {
  const expectedDetailTypes = getSeedDetailTypes(services);
  const seededDetailTypes = new Set(events.map((e) => e.detailType));

  const missing: string[] = [];
  for (const detailType of expectedDetailTypes) {
    if (!seededDetailTypes.has(detailType)) {
      missing.push(detailType);
    }
  }

  return { valid: missing.length === 0, missing };
}

/**
 * Validates that each seed event has a valid source matching a service that produces that detail-type.
 */
export function validateSeedSources(
  services: ServiceDefinition[],
  events: SeedEvent[]
): { valid: boolean; invalid: SeedEvent[] } {
  // Build a map of detail-type -> valid sources
  const validSources = new Map<string, Set<string>>();
  for (const service of services) {
    for (const producedEvent of service.producedEvents) {
      if (!validSources.has(producedEvent.detailType)) {
        validSources.set(producedEvent.detailType, new Set());
      }
      validSources.get(producedEvent.detailType)!.add(service.name);
    }
  }

  const invalid: SeedEvent[] = [];
  for (const event of events) {
    const sources = validSources.get(event.detailType);
    if (!sources || !sources.has(event.source)) {
      invalid.push(event);
    }
  }

  return { valid: invalid.length === 0, invalid };
}
