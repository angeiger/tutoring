import { parse } from 'yaml';
import { z } from 'astro/zod';
import kurseRoh from '../content/kurse.yaml?raw';
import angabenRoh from '../content/angaben.yaml?raw';

const stufe = z.object({
  id: z.string(),
  name: z.string(),
  personen: z.string(),
  ab: z.number().optional(),
  preis: z.number(),
});

const festpreis = z.object({
  name: z.string(),
  dauer: z.string(),
  stunden: z.number(),
  personen: z.string(),
  mindestens: z.number(),
  preis: z.number(),
  termin: z.string().optional(),
  zeitraum: z.string().optional(),
});

const gruppe = z.object({
  id: z.enum(['abitur', 'pharmazie', 'medizin', 'biologie']),
  rolle: z.string(),
  name: z.string(),
  kurz: z.string(),
  pfad: z.string(),
  linktext: z.string(),
  satz: z.string(),
  crashkurs_titel: z.string().optional(),
  angebote: z.array(z.enum(['osterkurs', 'wochengruppe', 'crashkurs', 'einzelstunde'])),
});

const kurseSchema = z.object({
  probestunde: z.object({ name: z.string(), minuten: z.number(), ort: z.string(), gruppe: z.string(), preis: z.literal(0) }),
  staffel: z.array(stufe).length(3),
  wochengruppe: z.object({
    name: z.string(), minuten: z.number(), personen: z.string(), mindestens: z.number(), preis: z.number(), einheit: z.string(),
  }),
  crashkurs: festpreis,
  osterkurs: festpreis,
  gruppen: z.array(gruppe).length(4),
});

const angabenSchema = z.object({
  kontakt: z.object({ email: z.string() }),
  anschrift: z.array(z.string()),
  frankfurt_ab: z.number(),
  hausbesuch: z.string(),
  termine_offen: z.string(),
  abitur_chemie: z.string(),
  zahlung: z.object({ einzeln: z.string(), kurs: z.string() }),
  absage: z.object({ einzeln_stunden: z.number(), kurs_tage: z.number() }),
  freigaben: z.record(z.string(), z.object({ erledigt: z.boolean(), was: z.string() })),
});

export const kurse = kurseSchema.parse(parse(kurseRoh));
export const angaben = angabenSchema.parse(parse(angabenRoh));

export type Gruppe = (typeof kurse.gruppen)[number];
export type AngebotId = Gruppe['angebote'][number];

const NBSP = '\u00a0';

/** 20 → "20 €" with a non-breaking space. */
export const euro = (betrag: number): string => `${betrag}${NBSP}€`;

/** Keeps "3–8", "p-Orbitale" or "π-Bindung" on one line: a word joiner after the dash. */
export const ungetrennt = (text: string): string => text.replace(/(?<=[\dpsπ])([-–])(?=[\dA-ZÄÖÜ])/g, '$1\u2060');

const gruppenstufe = kurse.staffel.find((s) => s.ab) ?? kurse.staffel[kurse.staffel.length - 1];
if (!gruppenstufe) throw new Error('kurse.yaml: staffel is empty');

/** The claim and its mandatory qualifier. Never show the first without the second. */
export const werbezeile = {
  preis: gruppenstufe.preis,
  text: `Professionelle Chemie-Nachhilfe ab ${euro(gruppenstufe.preis)} pro Stunde`,
  zusatz: `pro Person, in Gruppen ab ${gruppenstufe.ab ?? 3} Personen`,
};

export interface Angebot {
  id: AngebotId;
  name: string;
  dauer: string;
  personen: string;
  preis: number;
  einheit: string;
  hinweis?: string;
}

/** Uniform view on every bookable format, for cards, topic pages and JSON-LD. */
export function angebot(id: AngebotId): Angebot {
  switch (id) {
    case 'einzelstunde': {
      const s = kurse.staffel.find((x) => x.id === 'einzelstunde');
      if (!s) throw new Error('kurse.yaml: einzelstunde missing');
      return { id, name: s.name, dauer: `60${NBSP}Min.`, personen: '1 Person', preis: s.preis, einheit: 'pro Stunde' };
    }
    case 'wochengruppe': {
      const w = kurse.wochengruppe;
      return { id, name: w.name, dauer: `${w.minuten}${NBSP}Min.`, personen: ungetrennt(`${w.personen}${NBSP}Personen`), preis: w.preis, einheit: `pro Person und Termin` };
    }
    default: {
      const k = kurse[id];
      return {
        id, name: k.name, dauer: k.dauer.replace(/ (Tage|Std\.)/g, `${NBSP}$1`), personen: ungetrennt(`${k.personen}${NBSP}Personen`),
        preis: k.preis, einheit: 'pro Person, Festpreis', hinweis: k.termin || k.zeitraum,
      };
    }
  }
}
