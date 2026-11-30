import { getCollection, getEntry, type CollectionEntry, type CollectionKey } from 'astro:content';

type Character = CollectionEntry<'characters'>;

/** Fractional year from a YYYY or YYYY-MM cover date, for placing things on a time axis. */
export function decimalYear(date: string): number {
  const [y, m] = date.split('-').map(Number);
  return m ? y + (m - 1) / 12 : y;
}

async function must<C extends CollectionKey>(collection: C, id: string, from: string) {
  const entry = await getEntry(collection, id);
  if (!entry) throw new Error(`${from} references unknown ${collection} entry "${id}"`);
  return entry;
}

export async function getCharacters() {
  const characters = await getCollection('characters');
  return characters.sort(
    (a, b) =>
      decimalYear(a.data.firstAppearance.date) - decimalYear(b.data.firstAppearance.date) ||
      a.data.name.localeCompare(b.data.name),
  );
}

export type Rivalry = CollectionEntry<'rivalries'> & { a: Character; b: Character; title: string };

/** Rivalries with both sides resolved, optionally limited to those involving one character. */
export async function getRivalries(characterId?: string): Promise<Rivalry[]> {
  const entries = await getCollection(
    'rivalries',
    (r) => !characterId || r.data.a.id === characterId || r.data.b.id === characterId,
  );
  const resolved = await Promise.all(
    entries.map(async (r) => {
      const a = await must('characters', r.data.a.id, `Rivalry "${r.id}"`);
      const b = await must('characters', r.data.b.id, `Rivalry "${r.id}"`);
      return { ...r, a, b, title: `${a.data.name} × ${b.data.name}` };
    }),
  );
  return resolved.sort((x, y) => decimalYear(x.data.firstMeeting.date) - decimalYear(y.data.firstMeeting.date));
}

/** The other side of a rivalry, from one character's point of view. */
export function opponent(r: Rivalry, characterId: string): Character {
  return r.a.id === characterId ? r.b : r.a;
}

export async function getEvents() {
  const events = await getCollection('events');
  const resolved = await Promise.all(
    events.map(async (e) => ({
      ...e,
      sides: await Promise.all(
        e.data.sides.map(async (s) => ({
          ...s,
          members: await Promise.all(s.members.map((m) => must('characters', m.id, `Event "${e.id}"`))),
        })),
      ),
    })),
  );
  return resolved.sort((a, b) => decimalYear(a.data.start) - decimalYear(b.data.start));
}
export type ResolvedEvent = Awaited<ReturnType<typeof getEvents>>[number];

export async function getEventsFor(characterId: string) {
  const events = await getEvents();
  return events
    .map((e) => ({ event: e, side: e.sides.find((s) => s.members.some((m) => m.id === characterId)) }))
    .filter((x): x is { event: ResolvedEvent; side: NonNullable<typeof x.side> } => Boolean(x.side));
}

export async function getFactions() {
  const [factions, characters] = await Promise.all([getCollection('factions'), getCharacters()]);
  return Promise.all(
    factions
      .sort((a, b) => a.data.name.localeCompare(b.data.name))
      .map(async (f) => ({
        ...f,
        leader: f.data.leader ? await must('characters', f.data.leader.id, `Faction "${f.id}"`) : undefined,
        base: f.data.base ? await must('realms', f.data.base.id, `Faction "${f.id}"`) : undefined,
        members: characters.filter((c) => c.data.teams.some((t) => t.id === f.id)),
      })),
  );
}

export async function getRealms() {
  const [realms, characters] = await Promise.all([getCollection('realms'), getCharacters()]);
  return Promise.all(
    realms.map(async (r) => ({
      ...r,
      natives: characters.filter((c) => c.data.home?.id === r.id),
      notable: await Promise.all(r.data.notable.map((n) => must('characters', n.id, `Realm "${r.id}"`))),
    })),
  );
}

export async function getUniverses() {
  const [universes, characters] = await Promise.all([getCollection('universes'), getCharacters()]);
  return universes
    .sort((a, b) => a.data.order - b.data.order)
    .map((u) => ({ ...u, notable: characters.filter((c) => u.data.notable.some((n) => n.id === c.id)) }));
}

export async function getStones() {
  const stones = await getCollection('stones');
  return stones.sort((a, b) => a.data.order - b.data.order);
}

export async function getEntities() {
  const entities = await getCollection('entities');
  return Promise.all(
    entities.map(async (e) => ({
      ...e,
      character: e.data.character ? await must('characters', e.data.character.id, `Entity "${e.id}"`) : undefined,
    })),
  );
}

export async function getPaths() {
  const paths = await getCollection('paths');
  return paths.sort((a, b) => a.data.order - b.data.order);
}

const STEP_META = {
  characters: { label: 'Character', href: (id: string) => `/characters/${id}/` },
  rivalries: { label: 'Rivalry', href: (id: string) => `/versus/${id}/` },
  events: { label: 'Event', href: (id: string) => `/events/${id}/` },
  realms: { label: 'Realm', href: (id: string) => `/realms/#${id}` },
  factions: { label: 'Faction', href: (id: string) => `/realms/#${id}` },
  universes: { label: 'Universe', href: (id: string) => `/cosmos/multiverse/#${id}` },
  stones: { label: 'Infinity Stone', href: (id: string) => `/cosmos/infinity-stones/#${id}` },
  entities: { label: 'Higher power', href: (id: string) => `/cosmos/#${id}` },
} as const;

/** Resolves a learning-path step to a title and link, failing the build if it points nowhere. */
export async function resolveStep(step: CollectionEntry<'paths'>['data']['steps'][number], pathId: string) {
  const entry = await must(step.type, step.id, `Path "${pathId}"`);
  let title: string;
  if (entry.collection === 'rivalries') {
    const [r] = (await getRivalries()).filter((x) => x.id === entry.id);
    title = r.title;
  } else if (entry.collection === 'events') {
    title = entry.data.title;
  } else if (entry.collection === 'universes') {
    title = `${entry.data.designation}: ${entry.data.name}`;
  } else {
    title = entry.data.name;
  }
  const meta = STEP_META[step.type];
  return { ...step, title, label: meta.label, href: meta.href(step.id) };
}
