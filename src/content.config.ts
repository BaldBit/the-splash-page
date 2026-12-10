import { defineCollection, reference, z, type SchemaContext } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { CLUSTER_IDS } from './lib/clusters';

const yaml = (dir: string) => glob({ pattern: '**/*.yaml', base: `./src/content/${dir}` });

/** Cover date as YYYY or YYYY-MM. Cover dates run ~2-3 months ahead of on-sale dates. */
const coverDate = z.string().regex(/^\d{4}(-\d{2})?$/, 'Use YYYY or YYYY-MM');

/** A comic issue citation, e.g. "Tales of Suspense #39" with its cover date. */
const issue = z.object({ title: z.string(), date: coverDate });

const screenAppearance = z.object({ title: z.string(), year: z.number().int() });

const deviation = z.object({
  aspect: z.string(),
  comics: z.string(),
  mcu: z.string(),
  /** changed = altered, merged = combined with another character/story, invented = MCU-only, omitted = left out. */
  kind: z.enum(['changed', 'merged', 'invented', 'omitted']),
});

/** 1-7 ratings in the style of the Official Handbook power grid. Approximate, for comparison only. */
const rating = z.number().int().min(1).max(7);
const powerGrid = z.object({
  intelligence: rating,
  strength: rating,
  speed: rating,
  durability: rating,
  energy: rating,
  fighting: rating,
});

/**
 * Provenance shared by every factual entry. `verified` means each fact in the entry was checked
 * against the listed sources, so a verified entry must cite at least one.
 */
const sourced = <T extends z.ZodRawShape>(shape: T) =>
  z
    .object({
      ...shape,
      sources: z.array(z.object({ label: z.string(), url: z.string().url() })).default([]),
      verified: z.boolean().default(false),
    })
    .refine((d) => !d.verified || (d.sources?.length ?? 0) > 0, {
      message: 'A verified entry must list at least one source',
      path: ['sources'],
    });

const realms = defineCollection({
  loader: yaml('realms'),
  schema: sourced({
    name: z.string(),
    /** Ring on the realms map, from the centre outwards. */
    region: z.enum(['earth', 'nine-realms', 'cosmos', 'beyond']),
    kind: z.enum(['planet', 'nation', 'realm', 'dimension', 'world']),
    summary: z.string(),
    onScreen: z.string().optional(),
    /** Characters tied to the place who are not natives (natives come from character.home). */
    notable: z.array(reference('characters')).default([]),
  }),
});

const factions = defineCollection({
  loader: yaml('factions'),
  schema: sourced({
    name: z.string(),
    alignment: z.enum(['hero', 'villain', 'neutral']),
    firstAppearance: issue.optional(),
    leader: reference('characters').optional(),
    base: reference('realms').optional(),
    summary: z.string(),
    onScreen: z.string().optional(),
  }),
});

/** A freely licensed photo; credit and license are required so every image can be attributed. */
const photo = (image: SchemaContext['image']) =>
  z.object({
    src: image(),
    alt: z.string(),
    credit: z.string(),
    license: z.string(),
    licenseUrl: z.string().url().optional(),
    source: z.string().url(),
  });

const characters = defineCollection({
  loader: yaml('characters'),
  schema: ({ image }) => sourced({
    name: z.string(),
    realName: z.string(),
    alignment: z.enum(['hero', 'villain', 'antihero']),
    cluster: z.enum(CLUSTER_IDS),
    home: reference('realms').optional(),
    firstAppearance: issue,
    creators: z.array(z.string()).min(1),
    /** Faction membership; a faction's member list is derived from this. */
    teams: z.array(reference('factions')).default([]),
    powers: z.array(z.string()).min(1),
    powerGrid,
    summary: z.string(),
    origin: z.string(),
    mcu: z
      .object({
        actor: z.string(),
        debut: screenAppearance,
        deviations: z.array(deviation).default([]),
      })
      .optional(),
    /** The character's comics history: the heart of the page. */
    comics: z
      .object({
        /** Publication history, oldest first: who made the character and what changed in each period. */
        eras: z.array(z.object({ years: z.string(), title: z.string(), summary: z.string() })).min(1),
        /** Landmark stories; `start` marks good places for a new reader to begin. */
        storylines: z
          .array(
            z.object({
              title: z.string(),
              issues: z.string().optional(),
              date: coverDate,
              summary: z.string(),
              start: z.boolean().default(false),
            }),
          )
          .default([]),
        affiliations: z.array(z.string()).default([]),
        supportingCast: z.array(z.string()).default([]),
        alternateVersions: z.array(z.string()).default([]),
      })
      .optional(),
    /** portrait: the character (cosplay); actor: the MCU performer. */
    images: z.object({ portrait: photo(image).optional(), actor: photo(image).optional() }).default({}),
  }),
});

const rivalries = defineCollection({
  loader: yaml('rivalries'),
  schema: sourced({
    a: reference('characters'),
    b: reference('characters'),
    kind: z.enum(['nemesis', 'rival']),
    firstMeeting: issue.extend({ summary: z.string() }),
    dynamic: z.string(),
    keyBattles: z.array(issue.extend({ summary: z.string() })).default([]),
    mcu: z.object({ firstClash: screenAppearance, summary: z.string() }).optional(),
  }),
});

const events = defineCollection({
  loader: yaml('events'),
  schema: sourced({
    title: z.string(),
    start: coverDate,
    end: coverDate,
    issues: z.string(),
    creators: z.array(z.string()).min(1),
    summary: z.string(),
    sides: z
      .array(
        z.object({
          name: z.string(),
          stance: z.enum(['hero', 'villain', 'neutral']),
          /** Only characters a source names on this side; a side can be described by its note alone. */
          members: z.array(reference('characters')).default([]),
          note: z.string().optional(),
        }),
      )
      .min(1),
    outcome: z.string(),
    mcu: z.object({ title: z.string(), year: z.number().int().optional(), note: z.string() }).optional(),
  }),
});

/** A universe in the Marvel multiverse, e.g. Earth-616. */
const universes = defineCollection({
  loader: yaml('universes'),
  schema: sourced({
    designation: z.string(),
    name: z.string(),
    medium: z.enum(['comics', 'mcu', 'both']),
    summary: z.string(),
    notable: z.array(reference('characters')).default([]),
    order: z.number().int(),
  }),
});

const stoneColor = z.enum(['blue', 'yellow', 'red', 'purple', 'green', 'orange']);

/** One of the six Infinity Stones (Infinity Gems in the comics). */
const stones = defineCollection({
  loader: yaml('stones'),
  schema: sourced({
    name: z.string(),
    ability: z.string(),
    mcuColor: stoneColor,
    /** Original comics colour (1972–2016); Marvel Legacy (2017) recoloured the Gems to match the films. */
    comicsColor: stoneColor,
    gauntlet: z.enum(['thumb', 'index', 'middle', 'ring', 'little', 'back']),
    container: z.string().optional(),
    mcuFirst: z.object({ title: z.string(), year: z.number().int() }),
    comicsFirst: issue.optional(),
    order: z.number().int(),
  }),
});

/** Higher powers, grouped into tiers defined in lib/cosmic.ts. */
const entities = defineCollection({
  loader: yaml('entities'),
  schema: sourced({
    name: z.string(),
    tier: z.enum(['supreme', 'judge', 'abstract', 'force', 'race']),
    firstAppearance: issue,
    creators: z.array(z.string()).min(1),
    summary: z.string(),
    onScreen: z.string().optional(),
    /** A character page that covers the same being, if there is one. */
    character: reference('characters').optional(),
  }),
});

/** Feature pages about a film, such as the Avengers: Doomsday guide. Entries live in one YAML file. */
const features = defineCollection({
  loader: file('src/content/features.yaml'),
  schema: sourced({
    title: z.string(),
    /** The site page that presents this feature. */
    path: z.string().regex(/^\/.*\/$/),
    /** US release date, YYYY-MM-DD. */
    release: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    directors: z.array(z.string()).min(1),
    writers: z.array(z.string()).min(1),
    premise: z.string(),
    villain: reference('characters'),
    /** Facts about the film itself, each one a short sentence. */
    notes: z.array(z.string()).default([]),
    /** The teams that converge, in the order the page shows them. */
    teams: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          universe: reference('universes').optional(),
          blurb: z.string(),
        }),
      )
      .min(1),
    cast: z.array(
      z.object({
        actor: z.string(),
        role: z.string(),
        team: z.string(),
        character: reference('characters').optional(),
      }),
    ),
    /** What to watch first. `essential` marks the ones the story leans on most. */
    watchlist: z.array(
      z.object({
        title: z.string(),
        year: z.string(),
        kind: z.enum(['film', 'series']),
        essential: z.boolean().default(false),
        why: z.string(),
        characters: z.array(reference('characters')).default([]),
      }),
    ),
  }),
});

/** A learning-path step points at an entry in one of the collections above. */
const step = z.object({
  type: z.enum(['characters', 'rivalries', 'events', 'realms', 'factions', 'universes', 'stones', 'entities']),
  id: z.string(),
  note: z.string(),
});

const paths = defineCollection({
  loader: yaml('paths'),
  schema: z.object({
    title: z.string(),
    audience: z.string(),
    summary: z.string(),
    order: z.number().int(),
    steps: z.array(step).min(1),
  }),
});

export const collections = { realms, factions, characters, rivalries, events, universes, stones, entities, features, paths };
