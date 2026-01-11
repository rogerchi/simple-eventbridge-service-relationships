# EventBridge Service Graph

Visualize service relationships in event-driven architectures using Amazon EventBridge. This tool discovers event producers via Schema Registry and consumers via Rule tags, then generates a dependency graph.

📖 [Read the full article on DEV Community](https://dev.to/aws-builders/simple-service-relationships-in-eventbridge-3ao9)

## Quick Start

```bash
bun install
```

## Usage

**Run tests:**
```bash
bun test
```

**Generate graph locally (from example services):**
```bash
bun run scripts/generate-graph.ts
```

**Deploy infrastructure:**
```bash
bun run synth    # Preview CloudFormation
bun run deploy   # Deploy to AWS
```

**Seed sample events (after deployment):**
```bash
bun run seed
```

**Discover and graph from live AWS:**
```bash
bun run scripts/discover-and-graph.ts
```

## How It Works

1. Schema Discoverer automatically catalogs event types from your event bus
2. EventBridge Rules are tagged with `Service` to identify consumers
3. The graph generator combines producer/consumer data into Mermaid or DOT diagrams
