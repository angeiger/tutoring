/** Turns hero and atom section into the live scene where the device can carry it. */
import { EBENEN, ebeneBei } from '../scene/choreografie';
import type { Bild } from '../scene/scene';
import { erzwungeneStufe, waehleStufe } from '../scene/qualitaet';

const reise = document.querySelector<HTMLElement>('[data-reise]');
const atom = reise?.querySelector<HTMLElement>('[data-atom]');
const leinwand = reise?.querySelector('canvas');
const kopf = document.querySelector<HTMLElement>('[data-kopf]');

if (reise && atom && leinwand) {
  const stufe = waehleStufe();
  document.documentElement.dataset.stufe = stufe;
  if (stufe !== 'c') los(reise, atom, leinwand, stufe);
}

function los(reise: HTMLElement, atom: HTMLElement, leinwand: HTMLCanvasElement, stufe: 'a' | 'b') {
  const ebenen = EBENEN.map((e) => atom.querySelector<HTMLElement>(`[data-ebene="${e.id}"]`)!);
  const marken = [...reise.querySelectorAll<HTMLAnchorElement>('.szenenskala a')];
  const logo = ebenen.at(-1)!;

  // The logo panel turns to paper by itself during the journey, so the header must not react to it.
  delete logo.dataset.grund;
  logo.classList.remove('papier');
  EBENEN.forEach((e, i) => ebenen[i]!.style.setProperty('--anteil', String(Math.round((e.bis - e.von) * 1000) / 1000)));
  reise.classList.add('reise--live');
  reise.dataset.grund = 'dunkel';

  const abbruch = new AbortController();
  const { signal } = abbruch;
  let atomOben = 0, weg = 1, heroHoehe = 1, letztesPapier = -1, pZuletzt = -1;
  const vermesse = () => {
    const wegVorher = weg;
    const buehne = leinwand.clientHeight || innerHeight;
    atomOben = atom.getBoundingClientRect().top + scrollY;
    weg = Math.max(1, atom.offsetHeight - buehne);
    heroHoehe = Math.max(1, atomOben);
    letztesPapier = -1;
    // Turning the phone changes the length of the journey: stay at the same layer.
    if (pZuletzt > 0 && pZuletzt < 1 && Math.abs(weg - wegVorher) > 1) scrollTo({ top: atomOben + pZuletzt * weg, behavior: 'instant' });
  };
  vermesse();

  const ziel = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
  // A deep link below the scene has to survive the change in height.
  if (location.hash.length > 1) document.getElementById(ziel())?.scrollIntoView({ behavior: 'instant' });

  const grenze = (t: number) => Math.min(1, Math.max(0, t));
  const fortschritt = () => ({ anfahrt: grenze(scrollY / heroHoehe), p: grenze((scrollY - atomOben) / weg) });

  let aktiv = -1, imAtom = false;
  const beschrifte = () => {
    const { p } = fortschritt();
    pZuletzt = scrollY > atomOben ? p : -1;
    if (scrollY > atomOben + weg) kopf?.classList.remove('kopf--schwebt');
    const drin = scrollY > atomOben - innerHeight * 0.35 && p < 0.995;
    if (drin !== imAtom) reise.classList.toggle('reise--im-atom', (imAtom = drin));
    const i = scrollY > atomOben - innerHeight * 0.35 ? ebeneBei(p) : -1;
    if (i === aktiv) return;
    ebenen[aktiv]?.classList.remove('ist-aktiv');
    marken[aktiv]?.removeAttribute('aria-current');
    aktiv = i;
    ebenen[i]?.classList.add('ist-aktiv');
    marken[i]?.setAttribute('aria-current', 'true');
  };
  atom.addEventListener('focusin', (e) => {
    const ebene = (e.target as HTMLElement).closest('.ebene');
    if (ebene && !ebene.classList.contains('ist-aktiv')) ebene.querySelector('.ebene__marke')?.scrollIntoView({ behavior: 'instant' });
  }, { signal });
  addEventListener('scroll', beschrifte, { passive: true, signal });
  beschrifte();

  const faerbe = ({ papier, radius, x, y }: Pick<Bild, 'papier' | 'radius' | 'x' | 'y'>) => {
    // Header and last text turn only once paper lies under the far corner.
    const hell = papier > 0.965;
    if (kopf && scrollY < atomOben + atom.offsetHeight - 34) {
      // While the paper passes underneath, the header is a plain dark bar.
      kopf.classList.toggle('kopf--schwebt', scrollY <= atomOben + weg && (papier < 0.02 || hell));
      if (kopf.classList.contains('papier') !== hell) {
        kopf.classList.toggle('papier', hell);
        kopf.classList.toggle('dunkel', !hell);
      }
    }
    if (Math.abs(papier - letztesPapier) < 0.002) return;
    letztesPapier = papier;
    reise.style.setProperty('--papier-radius', `${radius.toFixed(1)}px`);
    reise.style.setProperty('--mitte-x', `${x.toFixed(1)}px`);
    reise.style.setProperty('--mitte-y', `${y.toFixed(1)}px`);
    reise.style.setProperty('--papier-zahl', papier.toFixed(3));
    // The scale sits at the right edge, where paper arrives earlier than in the far corner.
    const skalaHell = radius > Math.hypot(leinwand.clientWidth - x, 190);
    reise.style.setProperty('--skala-farbe', skalaHell ? '#1c2b2a' : '#f7f5f0');
    reise.style.setProperty('--skala-akzent', skalaHell ? '#0f766e' : '#2dd4bf');
    logo.classList.toggle('papier', hell);
    reise.classList.toggle('reise--hell', hell);
    reise.classList.toggle('reise--papier', papier > 0.01);
  };
  faerbe({ papier: 0, radius: 0, x: 0, y: 0 });

  /** Back to the stills without losing the reader's place. */
  const zurueck = () => {
    if (!reise.classList.contains('reise--live')) return;
    const unten = scrollY > atomOben + weg;
    const anker = unten ? document.querySelector('.reise ~ section') : ebenen[aktiv];
    const vorher = unten ? (anker?.getBoundingClientRect().top ?? 0) : 80;
    abbruch.abort();
    beobachter.disconnect();
    reise.classList.remove('reise--live', 'reise--bereit', 'reise--im-atom', 'reise--papier', 'reise--hell');
    kopf?.classList.remove('kopf--schwebt');
    logo.dataset.grund = 'papier';
    logo.classList.add('papier');
    document.documentElement.dataset.stufe = 'c';
    if (anker && scrollY > 0) scrollBy({ top: anker.getBoundingClientRect().top - vorher, behavior: 'instant' });
  };

  // Pinned text cannot be scrolled into view. Where it does not fit, the stills are the better page.
  let szene: { beenden: () => void } | undefined;
  const passt = () => ebenen.every((e) => {
    const tafel = e.querySelector('.ebene__tafel')!.getBoundingClientRect();
    return e.querySelector('.ebene__text')!.getBoundingClientRect().bottom - tafel.top <= leinwand.clientHeight;
  });
  const beobachter = new ResizeObserver(() => {
    vermesse();
    if (passt()) return;
    szene?.beenden();
    zurueck();
  });
  if (!passt()) { zurueck(); return; }
  beobachter.observe(reise);

  const lade = async () => {
    try {
      const { starteSzene } = await import('../scene/scene');
      if (signal.aborted) return;
      szene = starteSzene({
        leinwand,
        stufe,
        messen: !erzwungeneStufe(),
        fortschritt,
        beiBild: (bild) => {
          reise.classList.add('reise--bereit');
          faerbe(bild);
        },
        beiAufgabe: zurueck,
      });
      matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => {
        if (!e.matches) return;
        szene?.beenden();
        zurueck();
      }, { signal });
      const hinweis = reise.querySelector('.szene__ladung');
      addEventListener('pointermove', () => setTimeout(() => hinweis?.classList.add('ist-weg'), 2600), { once: true, passive: true, signal });
      addEventListener('scroll', () => hinweis?.classList.add('ist-weg'), { once: true, passive: true, signal });
    } catch {
      zurueck();
    }
  };
  const imLeerlauf = () => ('requestIdleCallback' in window ? requestIdleCallback(() => void lade(), { timeout: 1500 }) : setTimeout(() => void lade(), 200));
  if (document.readyState === 'complete') imLeerlauf();
  else addEventListener('load', imLeerlauf, { once: true });
}
export {};
