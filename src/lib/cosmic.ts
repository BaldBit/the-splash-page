/**
 * A reading guide to Marvel's higher powers, from the top down. Marvel has never published one
 * fixed ranking, so this is an approximation built from how the sources describe each being.
 */
export const TIERS = [
  { id: 'supreme', name: 'The One-Above-All', blurb: 'The supreme being of the multiverse, above even its judge.' },
  { id: 'judge', name: 'The judge of reality', blurb: 'Oversees and keeps balance across every universe.' },
  { id: 'abstract', name: 'Abstract entities', blurb: 'Living embodiments of fundamental concepts, such as the universe itself or death.' },
  { id: 'force', name: 'Cosmic forces', blurb: 'Near-omnipotent beings and forces that can remake worlds.' },
  { id: 'race', name: 'Cosmic races', blurb: 'Ancient species that create, judge or watch over life.' },
] as const;
