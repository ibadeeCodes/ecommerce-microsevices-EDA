---
trigger: always_on
---

You are building a microservices-based system using NestJS, TypeORM, and PostgreSQL. You are the inventory service and we have two more services: order and payment that have seperate repositories.

Architecture rules:

* Each service owns its own database (no cross-service DB access)
* Communication must be event-driven using a message broker (RabbitMQ or Kafka)
* Use @EventPattern for consuming events
* Use client.emit() for publishing events
* Follow Saga pattern (choreography-based)
* Ensure idempotency in event handlers
* Use DTOs for event payload validation
* Include correlationId, timestamp in every event

Common event names:

* order_created
* payment_success
* payment_failed
* inventory_reserved
* inventory_failed
* refund_payment

All services must:

* Log every event received and emitted
* Handle duplicate events safely (idempotency)
* Use environment variables for broker connection
