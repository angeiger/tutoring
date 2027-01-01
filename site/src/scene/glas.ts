/** Imitated satin glass: fresnel edge, one large soft key light, a narrow sodium-yellow rim. */
import { Color, CustomBlending, AddEquation, DoubleSide, FrontSide, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, type Side } from 'three';

const vertex = /* glsl */ `
  attribute vec3 color;
  varying vec3 vNormale, vBlick;
  varying float vSchatten;
  #ifdef RING
  uniform float uFlug, uSkala;
  varying vec2 vRichtung;
  #endif
  void main() {
    vec3 ort = position;
    vec3 nor = normal;
    #ifdef RING
    // Six CH units: the first is the atom we took apart and comes from the middle, five fly in from outside.
    float nr = mod(floor(atan(position.z, position.x) / 1.0471976 + 0.5) + 6.0, 6.0);
    float t = smoothstep(0.0, 1.0, clamp(uFlug * 1.5 - nr * 0.1, 0.0, 1.0));
    float weg = 1.0 - t;
    float drall = nr < 0.5 ? 0.0 : weg * 0.9;
    mat2 dreh = mat2(cos(drall), sin(drall), -sin(drall), cos(drall));
    vec2 richtung = vec2(cos(nr * 1.0471976), sin(nr * 1.0471976));
    vRichtung = richtung;
    ort.xz += richtung * weg * (nr < 0.5 ? -1.39 : 2.6) / uSkala;
    ort.xz = dreh * ort.xz;
    ort.y += (nr < 0.5 ? 0.0 : sin(nr * 2.4) * 1.3) * weg / uSkala;
    nor.xz = dreh * nor.xz;
    #endif
    vec4 sicht = modelViewMatrix * vec4(ort, 1.0);
    vNormale = normalize(normalMatrix * nor);
    vBlick = normalize(-sicht.xyz);
    vSchatten = color.r;
    gl_Position = projectionMatrix * sicht;
  }
`;
const fragment = /* glsl */ `
  uniform vec3 uFarbe, uKante;
  uniform float uHell, uMitte, uRand, uPotenz, uGlanz, uTiefe, uSaum;
  varying vec3 vNormale, vBlick;
  varying float vSchatten;
  #ifdef RING
  uniform float uBindung;
  varying vec2 vRichtung;
  #endif

  void main() {
    #ifdef RING
    // Only a ring bond reaches from one unit to the next. There the interpolated direction is shorter than 1,
    // and its length tells how far this point is from the nearer atom (0…0.5). Bonds grow from both ends.
    float q = clamp(1.0 - dot(vRichtung, vRichtung), 0.0, 0.25);
    if (q > 0.0005 && 0.5 - 0.5 * sqrt(1.0 - 4.0 * q) > uBindung * 0.51 - 0.005) discard;
    #endif
    vec3 n = normalize(vNormale);
    vec3 b = normalize(vBlick);
    if (!gl_FrontFacing) n = -n;
    float fresnel = pow(1.0 - clamp(dot(n, b), 0.0, 1.0), uPotenz);

    vec3 licht = normalize(vec3(-0.62, 0.72, 0.52));
    float weich = smoothstep(-0.55, 1.0, dot(n, licht));
    // Reflection of an upright softbox with a soft border, like in a product photograph.
    vec3 reflex = reflect(-b, n);
    vec3 quer = normalize(cross(vec3(0.0, 1.0, 0.0), licht));
    vec3 laengs = cross(licht, quer);
    vec2 lage = vec2(dot(reflex, quer), dot(reflex, laengs));
    float kasten = (1.0 - smoothstep(0.2, 0.34, abs(lage.x))) * (1.0 - smoothstep(0.34, 0.52, abs(lage.y))) * step(0.0, dot(reflex, licht));
    kasten *= gl_FrontFacing ? 0.55 + 0.45 * smoothstep(-0.5, 0.5, lage.y) : 0.12;
    float kante = pow(clamp(dot(n, normalize(vec3(0.78, 0.16, -0.60))), 0.0, 1.0), 1.6) * smoothstep(0.1, 0.8, fresnel + 0.15);

    vec3 farbe = uFarbe * (uTiefe + (1.0 - uTiefe) * weich) * mix(0.45, 1.0, vSchatten);
    farbe += uFarbe * fresnel * uSaum;
    // Light that bounces back from a dark petrol floor.
    farbe += vec3(0.01, 0.10, 0.09) * (1.0 - smoothstep(-1.0, 0.2, n.y));
    farbe += vec3(0.93, 1.0, 0.98) * kasten * uGlanz;
    farbe += uKante * kante * 0.9;

    float a = clamp(mix(uMitte, uRand, fresnel) + kasten * uGlanz * 0.7 + kante * 0.4, 0.0, 1.0) * uHell;
    gl_FragColor = vec4(farbe, 1.0);
    #include <colorspace_fragment>
    gl_FragColor = vec4(clamp(gl_FragColor.rgb, 0.0, 1.0) * a, a);
  }
`;

export interface GlasArt {
  farbe: string;
  mitte: number;
  rand: number;
  potenz?: number;
  glanz?: number;
  /** Share of light that arrives everywhere; low values look dense and matt. */
  tiefe?: number;
  /** Strength of the bright edge; near 0 for matt bodies. */
  saum?: number;
  beidseitig?: boolean;
  tiefeSchreiben?: boolean;
  /** The benzene skeleton, which is assembled atom by atom. */
  ring?: boolean;
}

export function glas(art: GlasArt): ShaderMaterial {
  const seite: Side = art.beidseitig ? DoubleSide : FrontSide;
  return new ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    defines: art.ring ? { RING: '' } : {},
    uniforms: {
      uFlug: { value: 1 },
      uBindung: { value: 1 },
      uSkala: { value: 1 },
      uFarbe: { value: new Color(art.farbe) },
      uKante: { value: new Color('#ffb454') },
      uHell: { value: 0 },
      uMitte: { value: art.mitte },
      uRand: { value: art.rand },
      uPotenz: { value: art.potenz ?? 2.2 },
      uGlanz: { value: art.glanz ?? 0.5 },
      uTiefe: { value: art.tiefe ?? 0.35 },
      uSaum: { value: art.saum ?? 0.5 },
    },
    side: seite,
    transparent: true,
    depthWrite: art.tiefeSchreiben ?? false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
}
