/** Map groupings for the universe map. Centres are in the map's 1600x1100 coordinate space. */
export const CLUSTERS = {
  avengers: { name: 'Avengers', center: [560, 480], color: 'var(--cluster-avengers)' },
  'fantastic-four': { name: 'Fantastic Four', center: [960, 860], color: 'var(--cluster-ff)' },
  'x-men': { name: 'X-Men', center: [1260, 250], color: 'var(--cluster-xmen)' },
  'spider-verse': { name: 'Spider-Verse', center: [280, 920], color: 'var(--cluster-spider)' },
  cosmic: { name: 'Cosmic', center: [1380, 760], color: 'var(--cluster-cosmic)' },
  multiverse: { name: 'Time & Multiverse', center: [860, 230], color: 'var(--cluster-time)' },
} as const;

export type ClusterId = keyof typeof CLUSTERS;
export const CLUSTER_IDS = Object.keys(CLUSTERS) as [ClusterId, ...ClusterId[]];
