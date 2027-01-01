/** Picks the stage: a = full, b = light, c = stills. The HTML itself is stage c. */
export type Wahl = 'a' | 'b' | 'c';

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/** ?stufe=a|b|c fixes the stage for tests: no detection and no stepping down. */
export function erzwungeneStufe(): Wahl | undefined {
  const wert = new URLSearchParams(location.search).get('stufe');
  return wert === 'a' || wert === 'b' || wert === 'c' ? wert : undefined;
}

export function waehleStufe(): Wahl {
  const erzwungen = erzwungeneStufe();
  if (erzwungen) return erzwungen;

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 'c';
  const verbindung = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (verbindung?.saveData) return 'c';

  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!gl) return 'c';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  if (SOFTWARE.test(name)) return 'c';

  const speicher = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const klein = matchMedia('(pointer: coarse), (max-width: 56.24rem)').matches;
  return klein || speicher < 4 || navigator.hardwareConcurrency < 4 ? 'b' : 'a';
}
