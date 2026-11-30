/**
 * Publishing ages of American comics. Boundaries are conventions historians argue
 * about, not hard facts; these are the commonly cited ones.
 */
export const ERAS = [
  { id: 'golden', name: 'Golden Age', start: 1938, end: 1955, blurb: 'Timely Comics launches Captain America and the first wave of costumed heroes.' },
  { id: 'silver', name: 'Silver Age', start: 1956, end: 1969, blurb: 'Fantastic Four #1 (1961) begins the "Marvel Age": flawed heroes in a shared world.' },
  { id: 'bronze', name: 'Bronze Age', start: 1970, end: 1985, blurb: 'Darker, socially aware stories; landmark deaths and the first big crossovers.' },
  { id: 'modern', name: 'Modern Age', start: 1986, end: null, blurb: 'Event comics, reboots and alternate universes, then the MCU from 2008.' },
] as const;

export type Era = (typeof ERAS)[number];

export function yearOf(date: string): number {
  return Number(date.slice(0, 4));
}

export function eraOf(date: string): Era {
  const year = yearOf(date);
  const era = ERAS.find((e) => year >= e.start && (e.end === null || year <= e.end));
  if (!era) throw new Error(`No era covers ${date}`);
  return era;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatCoverDate(date: string): string {
  const [year, month] = date.split('-');
  return month ? `${MONTHS[Number(month) - 1]} ${year}` : year;
}
