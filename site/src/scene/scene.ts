/** Live scene: one canvas behind hero and atom section. Loaded after the page, never required. */
import {
  BufferAttribute, Color, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, RingGeometry, Scene, Vector3, WebGLRenderer, type ShaderMaterial,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { zusammenbau, zustand, type Zustand } from './choreografie';
import { erzeugeWolke } from './wolke';
import { glas } from './glas';
import { C_C } from './orbital';
import modellUrl from '../assets/3d/atom.glb?url';

export type Stufe = 'a' | 'b';

export interface SzeneOptionen {
  leinwand: HTMLCanvasElement;
  stufe: Stufe;
  /** Reads the scroll position: way out of the hero, progress in the atom section. */
  fortschritt: () => { anfahrt: number; p: number };
  /** Called once per drawn frame. */
  beiBild?: (bild: Bild) => void;
  /** The device is too slow or lost its context: the page has to go on without the scene. */
  beiAufgabe: () => void;
  /** Step down when the device is too slow. */
  messen?: boolean;
  /** Fixed time and no smoothing, for stills and tests. */
  standbild?: boolean;
}

const PUNKTE = { a: 24000, b: 8000 } as const;
const PIXEL = { a: 2, b: 1.5 } as const;
/** What the page needs to know about the drawn frame. Lengths in CSS pixels. */
export interface Bild {
  p: number;
  /** 0 = dark, 1 = the paper disc covers the whole stage. */
  papier: number;
  radius: number;
  x: number;
  y: number;
}
/** Same border as in reise.css, so text and object always agree on the layout. */
const WEIT = matchMedia('(min-width: 56.25rem) and (min-aspect-ratio: 1/1)');
const MAX_FELD = 0.15 * 1.7; // 15 % of the radius
const NEIGUNG = 0.2; // tilt of the explosion axis on wide screens, rad

export function starteSzene(o: SzeneOptionen) {
  let stufe: Stufe = o.stufe;
  const renderer = new WebGLRenderer({ canvas: o.leinwand, alpha: true, antialias: true, powerPreference: stufe === 'a' ? 'high-performance' : 'default' });
  renderer.setClearColor(0x000000, 0);
  const szene = new Scene();
  const kamera = new PerspectiveCamera(30, 1, 0.1, 80);

  const { punkte, uniforms: w } = erzeugeWolke(PUNKTE[stufe]);
  punkte.renderOrder = 5;
  szene.add(punkte);

  // --- Logo: lies flat in the ring plane and takes over when the camera looks straight down.
  const logo = new Group();
  const strich = (7 / 44) * C_C;
  const logoMaterial = new MeshBasicMaterial({ color: '#2dd4bf', transparent: true, opacity: 0, depthWrite: false, depthTest: false }); // never cut by the fading bonds, parallel lines would read as double bonds
  const sechseck = new RingGeometry(C_C - strich / 2 / Math.cos(Math.PI / 6), C_C + strich / 2 / Math.cos(Math.PI / 6), 6, 1, Math.PI / 6);
  const kreis = new RingGeometry((21 / 44) * C_C - strich / 2, (21 / 44) * C_C + strich / 2, 96, 1);
  for (const g of [sechseck, kreis]) logo.add(new Mesh(g, logoMaterial));
  logo.rotation.x = -Math.PI / 2;
  logo.renderOrder = 6;
  szene.add(logo);

  // --- Model
  const teile: Record<string, { mesh: Mesh; material: ShaderMaterial; dicht: boolean }> = {};
  const PLUS = '#2dd4bf';
  const MINUS = '#ffb454';
  const satin = { mitte: 0.9, rand: 1, glanz: 0.5, tiefe: 0.12, tiefeSchreiben: true };
  const arten: Record<string, Parameters<typeof glas>[0] & { ordnung: number }> = {
    huelle_a: { farbe: '#9fe8dd', mitte: 0.03, rand: 0.8, potenz: 3.1, glanz: 0.6, beidseitig: true, ordnung: 8 },
    huelle_b: { farbe: '#9fe8dd', mitte: 0.03, rand: 0.8, potenz: 3.1, glanz: 0.6, beidseitig: true, ordnung: 8 },
    px_plus: { farbe: PLUS, ...satin, ordnung: 3 },
    px_minus: { farbe: MINUS, ...satin, ordnung: 3 },
    py_plus: { farbe: PLUS, ...satin, ordnung: 3 },
    py_minus: { farbe: MINUS, ...satin, ordnung: 3 },
    pz_plus: { farbe: PLUS, mitte: 0.06, rand: 0.5, glanz: 0.15, ordnung: 4 },
    pz_minus: { farbe: MINUS, mitte: 0.06, rand: 0.5, glanz: 0.15, ordnung: 4 },
    s2: { farbe: PLUS, mitte: 0.95, rand: 1, glanz: 0.42, tiefe: 0.12, beidseitig: true, tiefeSchreiben: true, ordnung: 3 },
    s2_innen: { farbe: MINUS, ...satin, ordnung: 2 },
    s1: { farbe: PLUS, mitte: 0.34, rand: 0.97, potenz: 1.5, glanz: 0.6, tiefe: 0.2, ordnung: 2 },
    kern_protonen: { farbe: '#d4944c', mitte: 1, rand: 1, glanz: 0.12, tiefe: 0.02, saum: 0.06, tiefeSchreiben: true, ordnung: 1 },
    kern_neutronen: { farbe: '#8fa5a1', mitte: 1, rand: 1, glanz: 0.1, tiefe: 0.02, saum: 0.06, tiefeSchreiben: true, ordnung: 1 },
    benzol_geruest: { farbe: '#dfe9e6', mitte: 1, rand: 1, glanz: 0.3, tiefe: 0.2, tiefeSchreiben: true, ring: true, ordnung: 1 },
    benzol_pi_oben: { farbe: PLUS, mitte: 0.3, rand: 0.9, glanz: 0.35, ordnung: 4 },
    benzol_pi_unten: { farbe: MINUS, mitte: 0.3, rand: 0.9, glanz: 0.35, ordnung: 0 },
  };
  let modellDa = false;
  new GLTFLoader().load(
    modellUrl,
    (gltf) => {
      const netze: Mesh[] = [];
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((k) => { if ((k as Mesh).isMesh) netze.push(k as Mesh); });
      for (const mesh of netze) {
        const name = arten[mesh.name] ? mesh.name : (mesh.parent?.name ?? '');
        const art = arten[name];
        if (!art) continue;
        if (!mesh.geometry.getAttribute('color')) {
          mesh.geometry.setAttribute('color', new BufferAttribute(new Float32Array(mesh.geometry.getAttribute('position').count * 3).fill(1), 3));
        }
        const halter = new Group();
        mesh.matrix.copy(mesh.matrixWorld);
        mesh.matrixAutoUpdate = false;
        const material = glas(art);
        mesh.material = material;
        mesh.renderOrder = art.ordnung;
        mesh.frustumCulled = false;
        // The model splits the shell along x and has a ring corner on x; the journey needs y and z.
        if (name.startsWith('huelle')) halter.rotation.z = -Math.PI / 2;
        if (name.startsWith('benzol')) halter.rotation.y = Math.PI / 2;
        halter.add(mesh);
        szene.add(halter);
        material.uniforms.uSkala!.value = mesh.matrix.elements[0];
        teile[name] = { mesh, material, dicht: art.tiefeSchreiben ?? false };
      }
      modellDa = true;
      bildAnfordern();
    },
    undefined,
    () => { if (!beendet) { beenden(); o.beiAufgabe(); } }, // the texts need their object: back to the stills
  );

  const setze = (name: string, y: number, hell: number, x = 0, tiefe = 0) => {
    const t = teile[name];
    if (!t) return;
    t.mesh.parent!.position.set(x, y, tiefe);
    t.mesh.parent!.visible = hell > 0.004;
    t.material.uniforms.uHell!.value = Math.min(1, hell);
    // A nearly invisible body must not cut holes into what lies behind it.
    t.material.depthWrite = t.dicht && hell > 0.5;
  };

  // --- Stage geometry
  const start = o.fortschritt();
  let weicheAnfahrt = start.anfahrt, weichesP = start.p;
  let breite = 1, hoehe = 1, breitbild = true, puffer = '';
  let mitteX = 0.5, mitteY = 0.5, abstandFaktor = 1;
  const blick = () => {
    // On phones the cloud sits high above the headline and moves down a little for the exploded view.
    mitteY = breitbild ? 0.52 : 0.265 + 0.045 * Math.min(1, weicheAnfahrt);
    kamera.setViewOffset(breite, hoehe, (0.5 - mitteX) * breite, (0.5 - mitteY) * hoehe, breite, hoehe);
  };
  const vermesse = () => {
    breite = Math.max(1, o.leinwand.clientWidth);
    hoehe = Math.max(1, o.leinwand.clientHeight);
    breitbild = WEIT.matches;
    // Every call allocates the drawing buffer anew, so only when something has changed.
    const dichte = Math.min(window.devicePixelRatio || 1, PIXEL[stufe]);
    if (`${breite} ${hoehe} ${dichte}` !== puffer) {
      puffer = `${breite} ${hoehe} ${dichte}`;
      renderer.setDrawingBufferSize(breite, hoehe, dichte);
    }
    const kasten = breitbild ? { b: breite * 0.54, h: hoehe } : { b: breite, h: hoehe * 0.53 };
    mitteX = breitbild ? 0.7 : 0.5;
    abstandFaktor = (hoehe / kasten.h) * Math.max(1, (0.92 * kasten.h) / kasten.b);
    kamera.aspect = breite / hoehe;
    blick();
    bildAnfordern();
  };

  // --- Positive charge: pointer or finger, otherwise a slow drift
  const ladung = { x: 0, y: 0, aktiv: false };
  const feld = new Vector3(), tempo = new Vector3(), soll = new Vector3(), rechts = new Vector3(), hoch = new Vector3(), ziel = new Vector3();
  const zeiger = (e: PointerEvent) => {
    const r = o.leinwand.getBoundingClientRect();
    ladung.x = e.clientX - r.left - mitteX * breite;
    ladung.y = e.clientY - r.top - mitteY * hoehe;
    ladung.aktiv = true;
    bildAnfordern();
  };
  const zeigerWeg = (e: PointerEvent) => { if (e.pointerType !== 'mouse' || e.type === 'pointerleave') ladung.aktiv = false; };
  window.addEventListener('pointermove', zeiger, { passive: true });
  window.addEventListener('pointerdown', zeiger, { passive: true });
  window.addEventListener('pointerup', zeigerWeg, { passive: true });
  window.addEventListener('pointercancel', zeigerWeg, { passive: true });
  document.documentElement.addEventListener('pointerleave', zeigerWeg);

  // --- Frame
  const z = {} as Zustand;
  let zeit = o.standbild ? 2 : 0, letzte = 0, anfrage = 0, sichtbar = true, beendet = false;
  let gemessen = 0, summe = 0, imAtomGemessen = false;
  const logoHell = new Color('#2dd4bf'), logoPapier = new Color('#0f766e');

  function bildAnfordern() {
    if (!anfrage && sichtbar && !document.hidden && !beendet) anfrage = requestAnimationFrame(bild);
  }

  function bild(jetzt: number) {
    anfrage = 0;
    // 60 pictures per second are plenty: on 120 Hz screens every other one saves half the battery.
    if (!o.standbild && letzte && jetzt - letzte < 10) { bildAnfordern(); return; }
    const roh = letzte ? (jetzt - letzte) / 1000 : 1 / 60;
    letzte = jetzt;
    const dt = Math.min(roh, 0.05);
    if (!o.standbild) zeit += dt;

    const f = o.fortschritt();
    const nach = o.standbild ? 1 : 1 - Math.exp(-dt / 0.15);
    weicheAnfahrt += (f.anfahrt - weicheAnfahrt) * nach;
    weichesP += (f.p - weichesP) * nach;
    zustand(weicheAnfahrt, weichesP, z);
    if (!breitbild) blick();

    // Camera on a sphere around the active layer; `up` is derived so that looking straight down works.
    const az = z.drehung, el = z.hoehe;
    const abstand = z.abstand * abstandFaktor;
    ziel.set(0, z.ziel, 0);
    kamera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(abstand).add(ziel);
    hoch.set(-Math.sin(az) * Math.sin(el), Math.cos(el), -Math.cos(az) * Math.sin(el));
    rechts.set(Math.cos(az), 0, -Math.sin(az));
    const roll = breitbild ? NEIGUNG * (1 - z.zusammen) : 0;
    kamera.up.copy(hoch).multiplyScalar(Math.cos(roll)).addScaledVector(rechts, Math.sin(roll));
    kamera.lookAt(ziel);

    // Polarisation: a damped spring pulls the cloud towards the charge.
    const proPixel = (2 * Math.tan((kamera.fov * Math.PI) / 360) * abstand) / hoehe;
    if (ladung.aktiv && !o.standbild) {
      soll.copy(rechts).multiplyScalar(ladung.x * proPixel).addScaledVector(hoch, -ladung.y * proPixel);
      const laenge = soll.length() || 1;
      soll.multiplyScalar((MAX_FELD * Math.tanh(laenge / 1.6)) / laenge);
    } else {
      const wucht = o.standbild ? 0 : MAX_FELD * 0.4;
      soll.set(Math.sin(zeit * 0.5), 0.6 * Math.sin(zeit * 0.37 + 1), Math.cos(zeit * 0.43)).multiplyScalar(wucht);
    }
    soll.multiplyScalar(1 - z.zusammen);
    const steif = 95, daempfung = 9.5; // settles after about 0.6 s with one soft overshoot
    tempo.addScaledVector(soll.sub(feld), steif * dt).multiplyScalar(Math.exp(-daempfung * dt));
    feld.addScaledVector(tempo, dt);

    w.uZeit!.value = zeit;
    w.uDrehung!.value = Math.sin(zeit * 0.06) * 1.3 * (1 - Math.min(1, weichesP * 12));
    w.uFeld!.value.copy(feld);
    w.uVersatz!.value.set(z.s1, z.s2);
    w.uPx!.value.set(z.pWeit, z.p2, 0);
    w.uPz!.value.set(0, z.p2, z.pWeit);
    w.uZusammen!.value = z.zusammen;
    w.uHell!.value = z.wolke * (stufe === 'a' ? 1 : 1.5);
    w.uSchaerfe!.value = abstand;
    w.uGroesse!.value = 0.0135 * (stufe === 'a' ? 1 : 1.35) * (renderer.domElement.height / (2 * Math.tan((kamera.fov * Math.PI) / 360)));
    punkte.visible = z.wolke > 0.004;

    if (modellDa) {
      setze('huelle_a', z.huelleOben, z.huelle);
      setze('huelle_b', z.huelleUnten, z.huelle);
      // Each p orbital slides out along its own axis; the empty one (upright) stays pale.
      for (const n of ['px_plus', 'px_minus']) setze(n, z.p2, z.pOrbitale, z.pWeit);
      for (const n of ['py_plus', 'py_minus']) setze(n, z.p2, z.pOrbitale, 0, z.pWeit);
      for (const n of ['pz_plus', 'pz_minus']) setze(n, z.p2 + z.pWeit * 0.85, z.pOrbitale * 0.75);
      for (const n of ['s2', 's2_innen']) setze(n, z.s2, z.sOrbital);
      setze('s1', z.s1, z.innereSchale);
      setze('kern_protonen', z.kern, z.atomkern);
      setze('kern_neutronen', z.kern, z.atomkern);
      const bau = zusammenbau(weichesP);
      setze('benzol_geruest', 0, z.benzol > 0 ? bau.sicht * (1 - z.logo) : 0);
      const geruest = teile.benzol_geruest?.material.uniforms;
      if (geruest) { geruest.uFlug!.value = bau.flug; geruest.uBindung!.value = bau.bindung; }
      const flach = 1 - z.logo;
      for (const n of ['benzol_pi_oben', 'benzol_pi_unten']) {
        setze(n, 0, bau.pi * Math.max(0, z.piWolke * 2.2 - 1.2));
        teile[n]?.mesh.parent!.scale.set(1, Math.max(0.02, flach), 1);
      }
    }
    // Paper grows out of the middle of the ring until it covers the stage.
    const papier = Math.min(1, Math.max(0, (z.logo - 0.3) / 0.62));
    const x = mitteX * breite, y = mitteY * hoehe;
    const radius = papier ** 1.7 * (Math.hypot(Math.max(x, breite - x), Math.max(y, hoehe - y)) + 2);
    logoMaterial.opacity = Math.min(1, Math.max(0, z.logo * 2.4 - 0.5));
    logoMaterial.color.copy(logoHell).lerp(logoPapier, Math.min(1, (radius * proPixel) / 1.5));
    logo.visible = logoMaterial.opacity > 0;

    renderer.render(szene, kamera);
    o.beiBild?.({ p: weichesP, papier, radius, x, y });

    // Below 30 pictures per second, with a margin for screens that run at exactly 30.
    // 90 frames decide whether the device keeps up: once with the cloud, once more when the heavy model appears.
    if (!imAtomGemessen && modellDa && weichesP > 0.02) { imAtomGemessen = true; gemessen = 0; summe = 0; }
    if (o.messen && gemessen < 90 && roh < 0.5) {
      summe += roh;
      if (++gemessen === 90 && summe / 90 > 1 / 28) abstufen();
    }
    if (!o.standbild) bildAnfordern();
  }

  function abstufen() {
    if (stufe === 'b') { beenden(); o.beiAufgabe(); return; }
    stufe = 'b';
    gemessen = 0;
    summe = 0;
    punkte.geometry.setDrawRange(0, PUNKTE.b);
    vermesse();
  }

  function beenden() {
    beendet = true;
    cancelAnimationFrame(anfrage);
    beobachter.disconnect();
    groesse.disconnect();
    document.removeEventListener('visibilitychange', wieder);
    window.removeEventListener('pointermove', zeiger);
    window.removeEventListener('pointerdown', zeiger);
    window.removeEventListener('pointerup', zeigerWeg);
    window.removeEventListener('pointercancel', zeigerWeg);
    document.documentElement.removeEventListener('pointerleave', zeigerWeg);
    szene.traverse((k) => {
      const m = k as Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) (m.material as ShaderMaterial).dispose();
    });
    renderer.dispose();
    renderer.forceContextLoss();
  }

  const wieder = () => { letzte = 0; bildAnfordern(); };
  document.addEventListener('visibilitychange', wieder);
  const beobachter = new IntersectionObserver(([e]) => { sichtbar = !!e?.isIntersecting; wieder(); });
  beobachter.observe(o.leinwand);
  const groesse = new ResizeObserver(vermesse);
  groesse.observe(o.leinwand);
  o.leinwand.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (beendet) return;
    beenden();
    o.beiAufgabe();
  });
  vermesse();

  return {
    beenden,
    zeichne: () => bild(performance.now()),
    bereit: () => modellDa,
    info: () => ({ aufrufe: renderer.info.render.calls, dreiecke: renderer.info.render.triangles, stufe }),
  };
}
