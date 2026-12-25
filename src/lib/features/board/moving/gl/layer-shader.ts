/**
 * The one shader that draws a background's smooth layers (core/backgrounds/layers.ts): its
 * colours, clouds, glows, grain, lightning and shooting stars. Its text is fixed here; a
 * background only fills in the numbers and colours below.
 */
import { Color, Vector4, type IUniform } from 'three';
import { LAYERS, type Layer, type LayerKind } from '#lib/core/backgrounds/layers.ts';
import { NOISE } from './noise.ts';

/** The most smooth layers drawn at once; the ones over a particle or picture are drawn apart. */
export const MAX_SMOOTH = 10;

const SMOOTH: readonly LayerKind[] = ['colour', 'clouds', 'glow', 'grain', 'lightning', 'meteors'];
export const isSmooth = (layer: Layer): boolean => SMOOTH.includes(layer.kind);

const WHERE = Object.keys(
	LAYERS.clouds.params.flatMap((p) =>
		p.type === 'choice' && p.id === 'where' ? [p.options] : []
	)[0]
);

/** What every run of smooth layers shares: the time, the lightning and the shooting star now. */
export interface SkyUniforms extends Record<string, IUniform> {
	uTime: IUniform<number>;
	/** How lit the clouds and the bolt are, where it strikes and its shape. */
	uFlash: IUniform<Vector4>;
	/** Where a shooting star starts, which way it goes and how far along it is, or -1. */
	uMeteor: IUniform<Vector4>;
}
export const skyUniforms = (): SkyUniforms => ({
	uTime: { value: 0 },
	uFlash: { value: new Vector4() },
	uMeteor: { value: new Vector4(0, 0, 0, -1) }
});

export interface LayerUniforms extends SkyUniforms {
	uKind: IUniform<number[]>;
	uA: IUniform<Color[]>;
	uB: IUniform<Color[]>;
	uC: IUniform<Color[]>;
	uP: IUniform<Vector4[]>;
	uQ: IUniform<Vector4[]>;
	uR: IUniform<Vector4[]>;
	uS: IUniform<Vector4[]>;
	uSoft: IUniform<number[]>;
	uBase: IUniform<number>;
}
const each = <T>(make: () => T): T[] => Array.from({ length: MAX_SMOOTH }, make);

/** `base`: whether these layers are at the bottom, over nothing but black. */
export const layerUniforms = (sky: SkyUniforms, base: boolean): LayerUniforms => ({
	...sky,
	uKind: { value: each(() => 0) },
	uA: { value: each(() => new Color()) },
	uB: { value: each(() => new Color()) },
	uC: { value: each(() => new Color()) },
	uP: { value: each(() => new Vector4()) },
	uQ: { value: each(() => new Vector4()) },
	uR: { value: each(() => new Vector4()) },
	uS: { value: each(() => new Vector4()) },
	uSoft: { value: each(() => 0.4) },
	uBase: { value: base ? 1 : 0 }
});

/** Writes `layers`' settings into the shader's numbers. */
export function setLayers(u: LayerUniforms, layers: readonly Layer[]): void {
	for (let i = 0; i < MAX_SMOOTH; i++) {
		const layer = layers[i] as Layer | undefined;
		u.uKind.value[i] = layer ? SMOOTH.indexOf(layer.kind) + 1 : 0;
		if (!layer) continue;
		const { params } = layer;
		const n = (id: string) => Number(params[id]);
		const hex = (id: string) => String(params[id]);
		const [a, b, c] = [u.uA.value[i], u.uB.value[i], u.uC.value[i]];
		const [p, q, r, s] = [u.uP.value[i], u.uQ.value[i], u.uR.value[i], u.uS.value[i]];
		if (layer.kind === 'colour') {
			a.set(hex('top'));
			b.set(hex('bottom'));
			p.x = params.round ? 1 : 0;
		} else if (layer.kind === 'clouds') {
			a.set(hex('thin'));
			b.set(hex('middle'));
			c.set(hex('thick'));
			p.set(n('across'), n('up'), n('sideways'), n('rise'));
			q.set(n('churn'), n('curl'), n('detail'), WHERE.indexOf(hex('where')));
			r.set(n('reach'), n('amount'), n('contrast'), n('strength') * (params.glows ? -1 : 1));
			if (params.spiral) s.set(n('arms'), n('twist'), n('spin'), n('hole'));
			else s.set(0, 0, 0, 0);
			u.uSoft.value[i] = n('softness');
		} else if (layer.kind === 'glow') {
			a.set(hex('colour'));
			p.set(n('x') / 2, n('y') / 2, n('size'), n('strength'));
			q.set(n('pulse'), params.ring ? 1 : 0, 0, 0);
		} else if (layer.kind === 'grain') p.set(n('size'), n('strength'), 0, 0);
		else a.set(hex('colour'));
	}
}

export const LAYER_FRAGMENT = /* glsl */ `
#define MOST ${MAX_SMOOTH}
uniform vec2 uRes; uniform float uTime, uBase; uniform int uKind[MOST];
uniform vec3 uA[MOST], uB[MOST], uC[MOST]; uniform vec4 uP[MOST], uQ[MOST], uR[MOST], uS[MOST];
uniform float uSoft[MOST]; uniform vec4 uFlash, uMeteor;
${NOISE}
float boltX(float y){
  return uFlash.z + snoise(vec3(y*3., uFlash.w, 0.))*.06 + snoise(vec3(y*11., uFlash.w, 4.))*.025
    + snoise(vec3(y*37., uFlash.w, 9.))*.008;
}
// One colour over another; colours are kept multiplied by their alpha.
vec4 over(vec4 under, vec3 c, float a){ return vec4(mix(under.rgb, c, a), under.a + (1. - under.a)*a); }
// P: stretch x, y, drift x, y. Q: churn, curl, detail, where. R: reach, amount, contrast, strength
// (below 0: it glows). S: arms, twist, spin, hole.
vec4 clouds(vec4 col, vec3 a, vec3 b, vec3 c, vec4 P, vec4 Q, vec4 R, vec4 S, float soft, vec2 uv, vec2 p){
  float t = uTime, r = length(p) + 1e-4, lr = log(r), s = 0.;
  vec3 q;
  if (S.x > .5) {
    s = atan(p.y, p.x)*floor(S.x + .5) + lr*S.y*3. + t*S.z;
    q = vec3(cos(s), sin(s), lr*1.4 - t*.3*S.z)*P.x;
    q.z += t*Q.x;
  } else q = vec3(p*P.xy - P.zw*t, t*Q.x);
  vec2 w = vec2(0.);
  if (Q.y > .01) w = vec2(fbm(q*.73, 3), fbm(q*.73 + vec3(5.2, 1.3, 1.7), 3)) - .5;
  float n = fbm(q + vec3(w*1.6*Q.y, 0.), int(Q.z + .5));
  // How far it is past the place the clouds come from.
  float d = 0.; int k = int(Q.w + .5);
  if (k == 1) d = uv.y/R.x*(1. - w.x*.6);
  else if (k == 2) d = (1. - uv.y)/R.x;
  else if (k == 3) d = r*2./R.x;
  else if (k == 4) d = max(0., 1.3 - r*2.)/R.x;
  else if (k == 5) { float ac = dot(p, vec2(-.5, .86)) + w.y*.35; d = ac*ac*16./(R.x*R.x); }
  float v;
  if (S.x > .5) v = pow(.5 + .5*cos(s + (n - .5)*5.), 2.4)*(.3 + n)*R.z*R.y*smoothstep(1.5, 0., r) - d*.5;
  else v = (n - .47)*R.z + R.y - d*1.05;
  vec3 cc = mix(a, b, smoothstep(.15, .3 + soft*.7, v));
  cc = mix(cc, c, smoothstep(.5 + soft*.3, .95 + soft*.4, v)*.85);
  float al = smoothstep(0., soft, v)*min(abs(R.w), R.w < 0. ? 1.5 : 1.);
  if (S.w > 0.) al *= smoothstep(S.w*.4, S.w, r);
  return R.w < 0. ? vec4(col.rgb + cc*al, col.a) : over(col, cc, al);
}
void main(){
  vec2 uv = gl_FragCoord.xy/uRes;
  float asp = uRes.x/uRes.y;
  vec2 p = (gl_FragCoord.xy - .5*uRes)/min(uRes.x, uRes.y);
  vec4 col = vec4(0., 0., 0., uBase);
  for (int i = 0; i < MOST; i++) {
    int kind = uKind[i];
    if (kind == 0) break;
    if (kind == 1)
      col = vec4(mix(uB[i], uA[i], uP[i].x > .5 ? smoothstep(1., 0., length(p)) : smoothstep(0., 1., uv.y)), 1.);
    else if (kind == 2) col = clouds(col, uA[i], uB[i], uC[i], uP[i], uQ[i], uR[i], uS[i], uSoft[i], uv, p);
    else if (kind == 3) {
      float r = length(p - uP[i].xy)/uP[i].z;
      float g = uQ[i].y > .5
        ? smoothstep(1.15, .9, r)*smoothstep(.5, .85, r) + exp(-r*1.4)*.18*smoothstep(.5, .9, r)
        : exp(-r*r*2.2);
      // A pulse takes seven seconds, so it is a swell and never a flash.
      col.rgb += uA[i]*g*uP[i].w*(1. - uQ[i].x*(.5 + .5*sin(uTime*.9)));
    }
    else if (kind == 4) {
      vec2 g = gl_FragCoord.xy*(900./min(uRes.x, uRes.y))/uP[i].x;
      float dark = uP[i].y*.55*(hash(floor(g))*.6 + hash(floor(g*.5) + 7.)*.4);
      col = over(col, vec3(0.), dark);
    }
    else if (kind == 5 && uFlash.x > 0.) {
      float near = exp(-abs(uv.x - uFlash.z)*asp*2.2);
      float cl = smoothstep(.35, .8, fbm(vec3(p*vec2(1.6, 2.8), uTime*.03), 4));
      col.rgb += uA[i]*uFlash.x*(.2 + cl*1.2*(.4 + .6*near))*(.4 + .6*uv.y);
      float top = .82 + .1*fract(uFlash.w*7.31), dx = (uv.x - boltX(uv.y))*asp;
      float on = smoothstep(top + .04, top - .04, uv.y);
      // One fork part way down.
      float fork = .35 + .25*fract(uFlash.w*3.7), side = sign(fract(uFlash.w*5.3) - .5);
      float bdx = (uv.x - boltX(uv.y) - (fork - uv.y)*.35*side - snoise(vec3(uv.y*25., uFlash.w, 2.))*.01)*asp;
      float branch = smoothstep(.0025, 0., abs(bdx))*step(uv.y, fork)*smoothstep(fork - .25, fork - .05, uv.y);
      col.rgb += uA[i]*((smoothstep(.0035, 0., abs(dx))*2.2 + exp(-abs(dx)*70.)*.7)*on + branch*1.1)*uFlash.y;
    }
    else if (kind == 6 && uMeteor.w >= 0.) {
      vec2 d = vec2(cos(uMeteor.z), sin(uMeteor.z)), r = p - uMeteor.xy - d*uMeteor.w*.9;
      float along = -dot(r, d), off = dot(r, vec2(-d.y, d.x)), tail = .22*smoothstep(0., .25, uMeteor.w);
      col.rgb += uA[i]*(smoothstep(tail, 0., along)*step(0., along)*smoothstep(.003, 0., abs(off))*1.6
        + exp(-length(r)*140.)*1.2)*smoothstep(1., .7, uMeteor.w);
    }
  }
  gl_FragColor = col;
}`;
