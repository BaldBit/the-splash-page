/** Map groupings for the universe map. Centres are in the map's 1600x1250 coordinate space (see MAP_WIDTH/MAP_HEIGHT). */
export const CLUSTERS = {
  // Three rows, with room above each circle for its label.
  street: { name: 'Street & Supernatural', center: [330, 300], color: 'var(--cluster-street)' },
  multiverse: { name: 'Time & Multiverse', center: [820, 330], color: 'var(--cluster-time)' },
  'x-men': { name: 'X-Men', center: [1290, 330], color: 'var(--cluster-xmen)' },
  avengers: { name: 'Avengers', center: [600, 680], color: 'var(--cluster-avengers)' },
  cosmic: { name: 'Cosmic', center: [1330, 820], color: 'var(--cluster-cosmic)' },
  'spider-verse': { name: 'Spider-Verse', center: [240, 1010], color: 'var(--cluster-spider)' },
  'fantastic-four': { name: 'Fantastic Four', center: [900, 960], color: 'var(--cluster-ff)' },
} as const;

export type ClusterId = keyof typeof CLUSTERS;
export const CLUSTER_IDS = Object.keys(CLUSTERS) as [ClusterId, ...ClusterId[]];
