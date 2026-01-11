// Example service definitions for EventBridge Service Graph
// These represent a realistic e-commerce event-driven architecture

import type { ServiceDefinition } from './types';

/**
 * Order Service - Handles order lifecycle events
 * Produces: OrderCreated, OrderUpdated, OrderCancelled
 * Consumes: PaymentCompleted, InventoryReserved
 */
export const orderService: ServiceDefinition = {
  name: 'order-service',
  producedEvents: [
    { detailType: 'OrderCreated' },
    { detailType: 'OrderUpdated' },
    { detailType: 'OrderCancelled' },
  ],
  consumedEvents: [
    { detailType: 'PaymentCompleted' },
    { detailType: 'InventoryReserved' },
  ],
};

/**
 * Payment Service - Handles payment processing events
 * Produces: PaymentInitiated, PaymentCompleted, PaymentFailed
 * Consumes: OrderCreated, OrderCancelled
 */
export const paymentService: ServiceDefinition = {
  name: 'payment-service',
  producedEvents: [
    { detailType: 'PaymentInitiated' },
    { detailType: 'PaymentCompleted' },
    { detailType: 'PaymentFailed' },
  ],
  consumedEvents: [
    { detailType: 'OrderCreated' },
    { detailType: 'OrderCancelled' },
  ],
};

/**
 * Inventory Service - Handles inventory management events
 * Produces: InventoryReserved, InventoryReleased, StockUpdated
 * Consumes: OrderCreated, OrderCancelled, PaymentFailed
 */
export const inventoryService: ServiceDefinition = {
  name: 'inventory-service',
  producedEvents: [
    { detailType: 'InventoryReserved' },
    { detailType: 'InventoryReleased' },
    { detailType: 'StockUpdated' },
  ],
  consumedEvents: [
    { detailType: 'OrderCreated' },
    { detailType: 'OrderCancelled' },
    { detailType: 'PaymentFailed' },
  ],
};

/**
 * Shipping Service - Handles shipment lifecycle events
 * Produces: ShipmentCreated, ShipmentDispatched, ShipmentDelivered
 * Consumes: PaymentCompleted, InventoryReserved
 */
export const shippingService: ServiceDefinition = {
  name: 'shipping-service',
  producedEvents: [
    { detailType: 'ShipmentCreated' },
    { detailType: 'ShipmentDispatched' },
    { detailType: 'ShipmentDelivered' },
  ],
  consumedEvents: [
    { detailType: 'PaymentCompleted' },
    { detailType: 'InventoryReserved' },
  ],
};

/**
 * Notification Service - Handles notification events
 * Produces: NotificationSent, NotificationFailed, NotificationQueued
 * Consumes: OrderCreated, PaymentCompleted, ShipmentDispatched
 */
export const notificationService: ServiceDefinition = {
  name: 'notification-service',
  producedEvents: [
    { detailType: 'NotificationSent' },
    { detailType: 'NotificationFailed' },
    { detailType: 'NotificationQueued' },
  ],
  consumedEvents: [
    { detailType: 'OrderCreated' },
    { detailType: 'PaymentCompleted' },
    { detailType: 'ShipmentDispatched' },
  ],
};

/**
 * All example services for the EventBridge Service Graph demonstration
 */
export const exampleServices: ServiceDefinition[] = [
  orderService,
  paymentService,
  inventoryService,
  shippingService,
  notificationService,
];

/**
 * Gets all unique detail-types produced across all services
 */
export function getAllProducedDetailTypes(services: ServiceDefinition[]): string[] {
  const detailTypes = new Set<string>();
  for (const service of services) {
    for (const event of service.producedEvents) {
      detailTypes.add(event.detailType);
    }
  }
  return Array.from(detailTypes);
}

/**
 * Gets all unique detail-types consumed across all services
 */
export function getAllConsumedDetailTypes(services: ServiceDefinition[]): string[] {
  const detailTypes = new Set<string>();
  for (const service of services) {
    for (const event of service.consumedEvents) {
      detailTypes.add(event.detailType);
    }
  }
  return Array.from(detailTypes);
}
