// Service Graph Generator for EventBridge Service Graph
// Combines producer and consumer data to generate a visual graph

import type {
  ProducerRecord,
  ConsumerRecord,
  ServiceNode,
  ServiceEdge,
  ServiceGraph,
} from './types';

/**
 * Internal representation for graph generation
 */
interface GraphData {
  services: Map<string, {
    produces: Set<string>;
    consumes: Set<string>;
  }>;
  eventTypes: Map<string, {
    producers: Set<string>;
    consumers: Set<string>;
  }>;
}

/**
 * Generates a service graph from producer and consumer records.
 * Creates nodes for each unique service and directed edges based on shared detail-types.
 */
export class ServiceGraphGenerator {
  private readonly producers: ProducerRecord[];
  private readonly consumers: ConsumerRecord[];
  private readonly graphData: GraphData;

  constructor(producers: ProducerRecord[], consumers: ConsumerRecord[]) {
    this.producers = producers;
    this.consumers = consumers;
    this.graphData = this.buildGraphData();
  }

  /**
   * Builds the internal graph data structure from producer and consumer records.
   */
  private buildGraphData(): GraphData {
    const services = new Map<string, { produces: Set<string>; consumes: Set<string> }>();
    const eventTypes = new Map<string, { producers: Set<string>; consumers: Set<string> }>();

    // Process producers
    for (const producer of this.producers) {
      const serviceName = producer.source;
      const detailType = producer.detailType;

      // Add service if not exists
      if (!services.has(serviceName)) {
        services.set(serviceName, { produces: new Set(), consumes: new Set() });
      }
      services.get(serviceName)!.produces.add(detailType);

      // Add event type if not exists
      if (!eventTypes.has(detailType)) {
        eventTypes.set(detailType, { producers: new Set(), consumers: new Set() });
      }
      eventTypes.get(detailType)!.producers.add(serviceName);
    }

    // Process consumers
    for (const consumer of this.consumers) {
      const serviceName = consumer.serviceName;
      const detailType = consumer.detailType;

      // Add service if not exists
      if (!services.has(serviceName)) {
        services.set(serviceName, { produces: new Set(), consumes: new Set() });
      }
      services.get(serviceName)!.consumes.add(detailType);

      // Add event type if not exists
      if (!eventTypes.has(detailType)) {
        eventTypes.set(detailType, { producers: new Set(), consumers: new Set() });
      }
      eventTypes.get(detailType)!.consumers.add(serviceName);
    }

    return { services, eventTypes };
  }

  /**
   * Generates the service graph with nodes and edges.
   */
  generateGraph(): ServiceGraph {
    const nodes = this.generateNodes();
    const edges = this.generateEdges();
    return { nodes, edges };
  }

  /**
   * Creates unique nodes for each service.
   */
  private generateNodes(): ServiceNode[] {
    const nodes: ServiceNode[] = [];

    for (const [serviceName, data] of this.graphData.services) {
      nodes.push({
        id: serviceName,
        name: serviceName,
        producedEvents: Array.from(data.produces).sort(),
        consumedEvents: Array.from(data.consumes).sort(),
      });
    }

    return nodes.sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * Creates directed edges based on shared detail-types.
   * Aggregates multiple detail-types into single edges.
   */
  private generateEdges(): ServiceEdge[] {
    // Map to aggregate detail-types per service pair
    const edgeMap = new Map<string, Set<string>>();

    // For each event type, create edges from producers to consumers
    for (const [detailType, data] of this.graphData.eventTypes) {
      for (const producer of data.producers) {
        for (const consumer of data.consumers) {
          // Skip self-loops (service producing and consuming same event)
          if (producer === consumer) {
            continue;
          }

          const edgeKey = `${producer}|${consumer}`;
          if (!edgeMap.has(edgeKey)) {
            edgeMap.set(edgeKey, new Set());
          }
          edgeMap.get(edgeKey)!.add(detailType);
        }
      }
    }

    // Convert edge map to ServiceEdge array
    const edges: ServiceEdge[] = [];
    for (const [edgeKey, detailTypes] of edgeMap) {
      const parts = edgeKey.split('|');
      const from = parts[0] ?? '';
      const to = parts[1] ?? '';
      edges.push({
        from,
        to,
        detailTypes: Array.from(detailTypes).sort(),
        direction: 'produces',
      });
    }

    return edges.sort((a, b) => {
      const fromCompare = a.from.localeCompare(b.from);
      if (fromCompare !== 0) return fromCompare;
      return a.to.localeCompare(b.to);
    });
  }


  /**
   * Generates a Mermaid diagram representation of the graph.
   */
  toMermaid(): string {
    const graph = this.generateGraph();
    const lines: string[] = ['graph LR'];

    // Add nodes with labels
    for (const node of graph.nodes) {
      lines.push(`    ${this.sanitizeMermaidId(node.id)}["${node.name}"]`);
    }

    // Add edges with labels
    for (const edge of graph.edges) {
      const fromId = this.sanitizeMermaidId(edge.from);
      const toId = this.sanitizeMermaidId(edge.to);
      const label = edge.detailTypes.join(', ');
      lines.push(`    ${fromId} -->|"${label}"| ${toId}`);
    }

    return lines.join('\n');
  }

  /**
   * Sanitizes a string for use as a Mermaid node ID.
   */
  private sanitizeMermaidId(id: string): string {
    return id.replace(/-/g, '_');
  }

  /**
   * Generates a Graphviz DOT format representation of the graph.
   */
  toDot(): string {
    const graph = this.generateGraph();
    const lines: string[] = [
      'digraph ServiceGraph {',
      '    rankdir=LR;',
      '    node [shape=box, style=rounded];',
      '',
    ];

    // Add nodes
    for (const node of graph.nodes) {
      const nodeId = this.sanitizeDotId(node.id);
      lines.push(`    ${nodeId} [label="${node.name}"];`);
    }

    lines.push('');

    // Add edges
    for (const edge of graph.edges) {
      const fromId = this.sanitizeDotId(edge.from);
      const toId = this.sanitizeDotId(edge.to);
      const label = edge.detailTypes.join('\\n');
      lines.push(`    ${fromId} -> ${toId} [label="${label}"];`);
    }

    lines.push('}');
    return lines.join('\n');
  }

  /**
   * Sanitizes a string for use as a DOT node ID.
   */
  private sanitizeDotId(id: string): string {
    return id.replace(/-/g, '_');
  }

  /**
   * Generates an SVG representation of the graph using Graphviz.
   * Requires graphviz to be installed on the system.
   */
  async toSvg(): Promise<string> {
    const { exec } = await import('child_process');
    const { promisify } = await import('util');
    const execAsync = promisify(exec);

    const dotContent = this.toDot();

    try {
      const { stdout } = await execAsync('dot -Tsvg', {
        encoding: 'utf-8',
        maxBuffer: 10 * 1024 * 1024, // 10MB buffer for large graphs
      });
      
      // Write DOT content to stdin
      const { spawn } = await import('child_process');
      
      return new Promise((resolve, reject) => {
        const process = spawn('dot', ['-Tsvg']);
        let svgOutput = '';
        let errorOutput = '';

        process.stdout.on('data', (data) => {
          svgOutput += data.toString();
        });

        process.stderr.on('data', (data) => {
          errorOutput += data.toString();
        });

        process.on('close', (code) => {
          if (code === 0) {
            resolve(svgOutput);
          } else {
            reject(new Error(`Graphviz dot command failed with code ${code}: ${errorOutput}`));
          }
        });

        process.on('error', (err) => {
          reject(new Error(`Failed to execute Graphviz dot command: ${err.message}. Is Graphviz installed?`));
        });

        process.stdin.write(dotContent);
        process.stdin.end();
      });
    } catch (error) {
      throw new Error(
        `Failed to generate SVG: ${error instanceof Error ? error.message : error}. ` +
        'Make sure Graphviz is installed (brew install graphviz or apt-get install graphviz).'
      );
    }
  }
}
