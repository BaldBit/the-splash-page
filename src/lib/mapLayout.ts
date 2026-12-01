import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from 'd3';
import { CLUSTERS, type ClusterId } from './clusters';
import type { Rivalry } from './data';
import type { CollectionEntry } from 'astro:content';

export const MAP_WIDTH = 1600;
export const MAP_HEIGHT = 1250;

interface Node extends SimulationNodeDatum {
  id: string;
  cluster: ClusterId;
}

/**
 * Lays out the universe map at build time. d3-force seeds its randomness deterministically,
 * so the same data always produces the same map and the page needs no layout code at runtime.
 */
export function layoutUniverse(characters: CollectionEntry<'characters'>[], rivalries: Rivalry[]) {
  const nodes: Node[] = characters.map((c) => {
    const [cx, cy] = CLUSTERS[c.data.cluster].center;
    return { id: c.id, cluster: c.data.cluster, x: cx, y: cy };
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const links = rivalries.map((r) => ({ source: r.a.id, target: r.b.id }));

  forceSimulation(nodes)
    .force(
      'link',
      forceLink<Node, { source: string; target: string }>(links)
        .id((n) => n.id)
        .distance(120)
        .strength((l) => ((l.source as unknown as Node).cluster === (l.target as unknown as Node).cluster ? 0.5 : 0.02)),
    )
    .force('charge', forceManyBody().strength(-260))
    .force('collide', forceCollide(52))
    .force('x', forceX<Node>((n) => CLUSTERS[n.cluster].center[0]).strength(0.18))
    .force('y', forceY<Node>((n) => CLUSTERS[n.cluster].center[1]).strength(0.18))
    .stop()
    .tick(400);

  const clusters = (Object.keys(CLUSTERS) as ClusterId[])
    .map((id) => {
      const members = nodes.filter((n) => n.cluster === id);
      if (members.length === 0) return null;
      const cx = members.reduce((s, n) => s + n.x!, 0) / members.length;
      const cy = members.reduce((s, n) => s + n.y!, 0) / members.length;
      const r = Math.max(...members.map((n) => Math.hypot(n.x! - cx, n.y! - cy))) + 90;
      return { id, ...CLUSTERS[id], x: cx, y: cy, r, count: members.length };
    })
    .filter((c) => c !== null);

  return {
    position: (id: string) => {
      const n = byId.get(id)!;
      return { x: Math.round(n.x!), y: Math.round(n.y!) };
    },
    clusters,
  };
}
