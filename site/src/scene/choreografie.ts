/**
 * The whole journey as one table. Each row of EBENEN is a stretch of scroll progress,
 * each row of TABELLE a quantity with one value per state. Between two states the value
 * moves during the first part of the stretch (UEBERGANG) and then rests, so there is time
 * to read. Everything is a pure function of progress: scrolling back plays it in reverse.
 */
export const EBENEN = [
  { id: 'atom', von: 0, bis: 0.1 },
  { id: 'huelle', von: 0.1, bis: 0.24 },
  { id: 'p-orbitale', von: 0.24, bis: 0.38 },
  { id: 's-orbital', von: 0.38, bis: 0.52 },
  { id: 'innere-schale', von: 0.52, bis: 0.64 },
  { id: 'kern', von: 0.64, bis: 0.76 },
  { id: 'benzol', von: 0.76, bis: 0.9 },
  { id: 'logo', von: 0.9, bis: 1 },
] as const;

export const UEBERGANG = 0.48;

/** Columns: hero, atom, Hülle, 2p, 2s, 1s, Kern, Benzol, Logo. Lengths in Å along the explosion axis. */
export const TABELLE = {
  // camera
  abstand: [6.6, 7.6, 12.6, 14.2, 7.2, 2.15, 1.5, 11.3, 10.2],
  ziel: [0, 0, 0, 4.35, 0, -1.87, -2.47, 0, 0],
  hoehe: [0.18, 0.2, 0.26, 0.46, 0.5, 0.3, 0.24, 0.6, 1.5708],
  drehung: [0, 0.2, 0.45, 0.785, 0.785, 1.1, 1.7, 2.618, 3.1416],
  // positions along the axis
  huelleOben: [0, 0, 1.5, 9.4, 9.4, 9.4, 9.4, 0, 0],
  huelleUnten: [0, 0, -1.5, -3.4, -5.6, -5.6, -5.6, 0, 0],
  p2: [0, 0, 0, 4.5, 4.9, 4.9, 4.9, 0, 0],
  // how far each p orbital has slid out along its own axis
  pWeit: [0, 0, 0, 1.95, 1.2, 1.2, 1.2, 0, 0],
  s2: [0, 0, 0, 0, 0, 0.12, 0.12, 0, 0],
  s1: [0, 0, 0, 0, -2.25, -1.87, -1.87, 0, 0],
  kern: [0, 0, 0, 0, -2.25, -1.87, -2.47, 0, 0],
  // brightness of each object, 0 = invisible
  wolke: [1, 1, 0.85, 0.3, 0.16, 0.3, 0.12, 0.8, 0],
  huelle: [0, 0.34, 1, 0.12, 0.08, 0, 0, 0, 0],
  pOrbitale: [0, 0, 0, 1, 0.1, 0, 0, 0, 0],
  sOrbital: [0, 0, 0, 0.2, 1, 0.16, 0.05, 0, 0],
  innereSchale: [0, 0, 0, 0.3, 0.4, 1, 0.2, 0, 0],
  atomkern: [0, 0.2, 0.3, 0.3, 0.4, 0.85, 1, 0, 0],
  benzol: [0, 0, 0, 0, 0, 0, 0, 1, 0],
  piWolke: [0, 0, 0, 0, 0, 0, 0, 1, 0],
  // 0 = carbon atom, 1 = points sit in the π system
  zusammen: [0, 0, 0, 0, 0, 0, 0, 1, 1],
  // 0 = molecule, 1 = flat logo on paper
  logo: [0, 0, 0, 0, 0, 0, 0, 0, 1],
} as const satisfies Record<string, readonly number[]>;

export type Groesse = keyof typeof TABELLE;
export type Zustand = Record<Groesse, number>;

const sanft = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const begrenze = (t: number) => Math.min(1, Math.max(0, t));

/** How far the transition into stretch `i` has gone, 0…1, eased. */
export function eintritt(i: number, p: number): number {
  return sanft(roh(i, p));
}
function roh(i: number, p: number): number {
  const e = EBENEN[i]!;
  // The last stretch may use more of its length: nothing is left to read after it.
  const anteil = i === EBENEN.length - 1 ? 0.75 : UEBERGANG;
  return begrenze((p - e.von) / ((e.bis - e.von) * anteil));
}

const BENZOL = EBENEN.findIndex((e) => e.id === 'benzol');
/** What belongs to the single atom folds up and the camera backs off before the ring is built. */
const VORAUS = new Set<string>([
  'abstand', 'ziel', 'huelleOben', 'huelleUnten', 'p2', 'pWeit', 's2', 's1', 'kern',
  'huelle', 'pOrbitale', 'sOrbital', 'innereSchale', 'atomkern',
]);

/** The ring in order: six atoms arrive one after the other, the bonds close, the pi cloud lights up. All 0…1. */
export function zusammenbau(p: number) {
  const t = roh(BENZOL, p);
  const phase = (von: number, bis: number) => begrenze((t - von) / (bis - von));
  return { sicht: sanft(phase(0.3, 0.46)), flug: phase(0.3, 0.8), bindung: sanft(phase(0.72, 0.92)), pi: sanft(phase(0.84, 1)) };
}

/** `anfahrt` 0…1 is the way from the hero to the atom section, `p` the progress inside it. */
export function zustand(anfahrt: number, p: number, ziel: Zustand): Zustand {
  const schritte = [sanft(begrenze(anfahrt))];
  for (let i = 1; i < EBENEN.length; i++) schritte.push(eintritt(i, p));
  const voraus = sanft(begrenze(roh(BENZOL, p) * 2));
  for (const name of Object.keys(TABELLE) as Groesse[]) {
    const werte = TABELLE[name];
    let wert: number = werte[0]!;
    for (let i = 0; i < schritte.length; i++) wert += (werte[i + 1]! - werte[i]!) * (i === BENZOL && VORAUS.has(name) ? voraus : schritte[i]!);
    ziel[name] = wert;
  }
  return ziel;
}

export function ebeneBei(p: number): number {
  for (let i = EBENEN.length - 1; i >= 0; i--) if (p >= EBENEN[i]!.von) return i;
  return 0;
}
