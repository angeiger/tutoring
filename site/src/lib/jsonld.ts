import { angaben, angebot, euro, kurse, type AngebotId } from './daten';

/** JSON-LD nodes for the layout prop `jsonld`. Only mark up what is visible on the page itself. */
type Knoten = Record<string, unknown>;

const BASIS = 'https://einfachchemie.de';
const ORGANISATION_ID = `${BASIS}/#organisation`;
const adresse = (pfad: string): string => new URL(pfad, BASIS).href;
/** Structured data gets plain spaces instead of non-breaking ones. */
const glatt = (text: string): string => text.replace(/\u00a0/g, ' ');

const frankfurt: Knoten = { '@type': 'City', name: 'Frankfurt am Main' };
const anbieter: Knoten = { '@type': 'Organization', '@id': ORGANISATION_ID, name: 'Einfach Chemie', url: `${BASIS}/` };

const abschluss = (name: string, hochschule: string): Knoten => ({
  '@type': 'EducationalOccupationalCredential',
  name,
  credentialCategory: 'degree',
  recognizedBy: { '@type': 'CollegeOrUniversity', name: hochschule },
});

export function website(): Knoten {
  return {
    '@type': 'WebSite', '@id': `${BASIS}/#website`, url: `${BASIS}/`, name: 'Einfach Chemie', inLanguage: 'de',
    publisher: { '@id': ORGANISATION_ID },
  };
}

export function organisation(): Knoten {
  return {
    ...anbieter,
    logo: adresse('/apple-touch-icon.png'),
    email: angaben.kontakt.email,
    areaServed: frankfurt,
    founder: {
      '@type': 'Person',
      name: 'Andreas Geiger',
      jobTitle: 'Chemiker',
      hasCredential: [
        abschluss('M.Sc. Biomedizinische Chemie', 'Universität Mainz'),
        abschluss('B.Sc. Chemie', 'Goethe-Universität Frankfurt'),
      ],
    },
  };
}

interface Posten { name: string; preis: number; einheit: string; details: string }

function dienst(p: Posten, pfad: string, serviceType: string): Knoten {
  return {
    '@type': 'Service',
    name: p.name,
    serviceType,
    description: glatt(p.details),
    provider: anbieter,
    areaServed: frankfurt,
    offers: {
      '@type': 'Offer',
      url: adresse(pfad),
      price: p.preis,
      priceCurrency: 'EUR',
      description: glatt(`${euro(p.preis)} ${p.einheit}`),
    },
  };
}

function posten(id: AngebotId, name?: string): Posten {
  const a = angebot(id);
  return { name: name ?? a.name, preis: a.preis, einheit: a.einheit, details: `${a.dauer}, ${a.personen}` };
}

export interface Brotkrume { name: string; pfad: string }

export function brotkrumen(krumen: Brotkrume[]): Knoten {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: krumen.map((k, i) => ({ '@type': 'ListItem', position: i + 1, name: k.name, item: adresse(k.pfad) })),
  };
}

export interface Themenseite {
  pfad: string;
  /** Text of the last breadcrumb, as shown on the page. */
  name: string;
  /** What is taught, e.g. "Chemie-Nachhilfe für Pharmazie". */
  thema: string;
  angebote: { id: AngebotId; name?: string }[];
}

export function themenseite(s: Themenseite): Knoten[] {
  return [
    brotkrumen([{ name: 'Startseite', pfad: '/' }, { name: s.name, pfad: s.pfad }]),
    ...s.angebote.map((a) => dienst(posten(a.id, a.name), s.pfad, s.thema)),
  ];
}

/** Home page: every format of the price section has to be visible there. */
export function startseite(): Knoten[] {
  const p = kurse.probestunde;
  const formate: Posten[] = [
    { name: p.name, preis: p.preis, einheit: 'pro Person', details: `${p.minuten} Min., ${p.ort}, ${p.gruppe}` },
    ...kurse.staffel.map((s) => ({
      name: s.name, preis: s.preis, einheit: 'pro Person und Stunde',
      details: `60 Min., ${s.personen} ${s.personen === '1' ? 'Person' : 'Personen'}`,
    })),
    posten('wochengruppe'),
    posten('crashkurs'),
    posten('osterkurs'),
  ];
  return [website(), organisation(), ...formate.map((f) => dienst(f, '/', 'Chemie-Nachhilfe'))];
}
