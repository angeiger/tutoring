/** The electron cloud as one Points object. All motion happens in the vertex shader. */
import { BufferAttribute, BufferGeometry, Color, CustomBlending, AddEquation, OneFactor, Points, ShaderMaterial, Vector2, Vector3 } from 'three';
import { wolke } from './orbital';

const vertex = /* glsl */ `
  attribute vec3 aBenzol;
  attribute vec4 aMerkmal;
  uniform float uZeit, uDrehung, uZusammen, uGroesse, uHell, uSchaerfe;
  uniform vec3 uFeld;       // displacement towards the positive charge, world space
  uniform vec2 uVersatz;    // offsets of 1s and 2s along the explosion axis
  uniform vec3 uPx, uPz;    // where the two occupied p orbitals have moved
  uniform vec3 uPlus, uMinus;
  varying vec3 vFarbe;
  varying float vAlpha;

  void main() {
    float art = aMerkmal.x;
    float zufall = aMerkmal.z;
    vec3 ort = position;
    float r = length(ort);

    float c = cos(uDrehung), s = sin(uDrehung);
    ort.xz = mat2(c, -s, s, c) * ort.xz;

    // Outer electrons are held less tightly and follow the charge further.
    ort += uFeld * smoothstep(0.05, 1.5, r);

    vec3 phase = vec3(zufall, fract(zufall * 7.31), fract(zufall * 13.7)) * 6.2832;
    vec3 zittern = sin(uZeit * (1.1 + zufall) + phase) * 0.028 * (0.25 + min(r, 1.6));
    ort += zittern;
    if (art < 0.5) ort.y += uVersatz.x;
    else if (art < 1.5) ort.y += uVersatz.y;
    else ort += art < 2.5 ? uPx : uPz;

    // Each point leaves for the pi system a little earlier or later than its neighbours.
    float t = smoothstep(0.0, 1.0, clamp(uZusammen * 1.6 - zufall * 0.6, 0.0, 1.0));
    vec3 bogen = vec3(sin(phase.x), 0.35 * sin(phase.y), cos(phase.x)) * sin(3.14159 * t) * 0.9;
    vec3 ziel = mix(ort, aBenzol + zittern * 0.6, t) + bogen;

    vec4 sicht = modelViewMatrix * vec4(ziel, 1.0);
    gl_Position = projectionMatrix * sicht;

    // Points off the focal plane grow and fade, like in a macro lens.
    float tiefe = -sicht.z;
    float unschaerfe = abs(tiefe - uSchaerfe) / uSchaerfe;
    float wuchs = 1.0 + unschaerfe * 11.0 + 2.2 * step(0.965, zufall) * unschaerfe * 9.0;
    float kern = art < 0.5 ? mix(0.6, 1.0, uZusammen) : 1.0;
    float durchmesser = uGroesse * kern * (0.7 + 0.6 * fract(zufall * 5.7)) * wuchs / tiefe;
    gl_PointSize = max(durchmesser, 1.0);
    float verlust = min(durchmesser, 1.0);

    float vorzeichen = mix(aMerkmal.y, aMerkmal.w, step(0.5, t));
    vFarbe = vorzeichen > 0.0 ? uPlus : uMinus;
    vAlpha = uHell * verlust * verlust * (art < 0.5 ? mix(0.15, 0.75, t) : 0.75) / pow(wuchs, 1.3);
  }
`;

const fragment = /* glsl */ `
  varying vec3 vFarbe;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = (1.0 - smoothstep(0.25, 1.0, d)) * vAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vFarbe, 1.0);
    #include <colorspace_fragment>
    // Alpha 0 with premultiplied output: the light adds to whatever the page shows behind.
    gl_FragColor = vec4(gl_FragColor.rgb * a, 0.0);
  }
`;

export function erzeugeWolke(anzahl: number) {
  const daten = wolke(anzahl);
  const geometrie = new BufferGeometry();
  geometrie.setAttribute('position', new BufferAttribute(daten.atom, 3));
  geometrie.setAttribute('aBenzol', new BufferAttribute(daten.benzol, 3));
  geometrie.setAttribute('aMerkmal', new BufferAttribute(daten.merkmal, 4));
  const material = new ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      uZeit: { value: 0 },
      uDrehung: { value: 0 },
      uZusammen: { value: 0 },
      uGroesse: { value: 1 },
      uHell: { value: 1 },
      uSchaerfe: { value: 10 },
      uFeld: { value: new Vector3() },
      uVersatz: { value: new Vector2() },
      uPx: { value: new Vector3() },
      uPz: { value: new Vector3() },
      uPlus: { value: new Color('#2dd4bf') },
      uMinus: { value: new Color('#ffb454') },
    },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  });
  const punkte = new Points(geometrie, material);
  punkte.frustumCulled = false;
  return { punkte, uniforms: material.uniforms as Record<string, { value: any }> };
}
