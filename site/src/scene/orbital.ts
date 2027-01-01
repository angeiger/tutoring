/**
 * Electron positions of a carbon atom, drawn from the squared hydrogen-like
 * orbitals with effective nuclear charges (Clementi & Raimondi). Lengths in Å.
 * Ground state: 1s² 2s² 2p², the two p electrons in different orbitals (Hund).
 */
export const A0 = 0.529177;
export const Z_EFF = { s1: 5.673, s2: 3.217, p2: 3.136 } as const;
export const C_C = 1.39;

/** Which layer of the exploded view a point belongs to. */
export const ART = { s1: 0, s2: 1, px: 2, pz: 3 } as const;

type Radial = (r: number) => number;
const radial: Record<'s1' | 's2' | 'p2', Radial> = {
  s1: (r) => Math.exp(-Z_EFF.s1 * r),
  s2: (r) => (2 - Z_EFF.s2 * r) * Math.exp((-Z_EFF.s2 * r) / 2),
  p2: (r) => r * Math.exp((-Z_EFF.p2 * r) / 2),
};

const STUFEN = 2048;
const R_MAX = 14; // in a0; beyond this every density is below 1e-9

/** Inverse cumulative distribution of r² R(r)². */
function radialTabelle(f: Radial): Float32Array {
  const kumuliert = new Float64Array(STUFEN + 1);
  const dr = R_MAX / STUFEN;
  for (let i = 1; i <= STUFEN; i++) {
    const r = (i - 0.5) * dr;
    kumuliert[i] = kumuliert[i - 1]! + (r * f(r)) ** 2;
  }
  const gesamt = kumuliert[STUFEN]!;
  const invers = new Float32Array(STUFEN + 1);
  let j = 0;
  for (let i = 0; i <= STUFEN; i++) {
    const ziel = (i / STUFEN) * gesamt * 0.9995;
    while (j < STUFEN && kumuliert[j + 1]! < ziel) j++;
    const breite = kumuliert[j + 1]! - kumuliert[j]! || 1;
    invers[i] = (j + (ziel - kumuliert[j]!) / breite) * dr;
  }
  return invers;
}

/** Small deterministic generator, so that every visit and every still shows the same cloud. */
function zufallsquelle(saat: number): () => number {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Elektronenwolke {
  /** Position in the carbon atom. */
  atom: Float32Array;
  /** Position in the π system of benzene (ring in the xz plane, centred at the origin). */
  benzol: Float32Array;
  /** x = layer (ART), y = sign of ψ at this point, z = random phase, w = sign in the π system. */
  merkmal: Float32Array;
}

export function wolke(anzahl: number): Elektronenwolke {
  const zufall = zufallsquelle(6);
  const tabelle = { s1: radialTabelle(radial.s1), s2: radialTabelle(radial.s2), p2: radialTabelle(radial.p2) };
  const ziehe = (t: Float32Array) => {
    const u = zufall() * STUFEN;
    const i = Math.min(STUFEN - 1, Math.floor(u));
    return t[i]! + (t[i + 1]! - t[i]!) * (u - i); // in a0
  };

  const atom = new Float32Array(anzahl * 3);
  const benzol = new Float32Array(anzahl * 3);
  const merkmal = new Float32Array(anzahl * 4);

  for (let n = 0; n < anzahl; n++) {
    // Six electrons: 1s², 2s², 2p_x¹, 2p_z¹ (three.js axes; the empty 2p_y points up).
    const elektron = n % 6;
    const art = elektron < 2 ? 's1' : elektron < 4 ? 's2' : 'p2';
    const r = ziehe(tabelle[art]);
    const phi = zufall() * 2 * Math.PI;
    let kosinus = 2 * zufall() - 1;
    // The overall sign of ψ is arbitrary: the large outer part of 2s is chosen positive.
    let vorzeichen = art === 's2' ? -Math.sign(radial.s2(r)) : 1;
    let x: number, y: number, z: number;
    if (art === 'p2') {
      // Density of a p orbital ∝ cos²θ around its own axis.
      kosinus = Math.cbrt(kosinus);
      vorzeichen = Math.sign(kosinus);
    }
    const sinus = Math.sqrt(Math.max(0, 1 - kosinus * kosinus));
    const laengs = kosinus * r * A0;
    const quer1 = sinus * Math.cos(phi) * r * A0;
    const quer2 = sinus * Math.sin(phi) * r * A0;
    if (elektron === 4) [x, y, z] = [laengs, quer1, quer2];
    else if (elektron === 5) [x, y, z] = [quer1, quer2, -laengs]; // the model's second orbital is positive towards -z
    else [x, y, z] = [quer1, laengs, quer2];
    atom.set([x, y, z], n * 3);

    // π system: one 2p orbital per carbon, perpendicular to the ring.
    const ecke = (n * 7) % 6;
    const winkel = (ecke * Math.PI) / 3 + Math.PI / 6;
    const rp = ziehe(tabelle.p2) * A0;
    const kp = Math.cbrt(2 * zufall() - 1);
    const sp = Math.sqrt(Math.max(0, 1 - kp * kp));
    const fp = zufall() * 2 * Math.PI;
    benzol.set([Math.cos(winkel) * C_C + sp * Math.cos(fp) * rp, kp * rp, Math.sin(winkel) * C_C + sp * Math.sin(fp) * rp], n * 3);

    merkmal.set([art === 'p2' ? (elektron === 4 ? ART.px : ART.pz) : ART[art], vorzeichen, zufall(), Math.sign(kp)], n * 4);
  }
  return { atom, benzol, merkmal };
}
