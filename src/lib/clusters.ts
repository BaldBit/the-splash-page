/** Map groupings for the universe map. Centres are in the map's 1600x1100 coordinate space. */
export const CLUSTERS = {
  avengers: { name: 'Avengers', center: [620, 520], color: 'var(--cluster-avengers)' },
  'x-men': { name: 'X-Men', center: [1240, 340], color: 'var(--cluster-xmen)' },
  'spider-verse': { name: 'Spider-Verse', center: [330, 920], color: 'var(--cluster-spider)' },
  cosmic: { name: 'Cosmic', center: [1220, 840], color: 'var(--cluster-cosmic)' },
} as const;

export type ClusterId = keyof typeof CLUSTERS;
export const CLUSTER_IDS = Object.keys(CLUSTERS) as [ClusterId, ...ClusterId[]];
