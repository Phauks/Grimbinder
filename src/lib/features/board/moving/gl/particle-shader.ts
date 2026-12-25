/**
 * Particles of a background's particle layers (core/backgrounds/layers.ts): each is one small
 * square whose place, size and look the graphics card works out from the time and four numbers
 * of its own, so thousands cost the processor nothing.
 */
import { BufferAttribute, BufferGeometry } from 'three';
import { SPARKLE } from './sparkle.ts';

const CORNERS = [-1, -1, 1, -1, 1, 1, -1, 1];

export function particleSquares(count: number): BufferGeometry {
	const geometry = new BufferGeometry();
	const seed = new Float32Array(count * 16);
	const corner = new Float32Array(count * 8);
	const index = new Uint32Array(count * 6);
	for (let i = 0; i < count; i++) {
		const own = [Math.random(), Math.random(), Math.random(), Math.random()];
		for (let v = 0; v < 4; v++) {
			seed.set(own, (i * 4 + v) * 4);
			corner.set([CORNERS[v * 2], CORNERS[v * 2 + 1]], (i * 4 + v) * 2);
		}
		index.set(
			[0, 1, 2, 0, 2, 3].map((v) => i * 4 + v),
			i * 6
		);
	}
	// three.js counts what it draws by a position, which the shader works out itself.
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 12), 3));
	geometry.setAttribute('seed', new BufferAttribute(seed, 4));
	geometry.setAttribute('corner', new BufferAttribute(corner, 2));
	geometry.setIndex(new BufferAttribute(index, 1));
	return geometry;
}

// uM: size, vary, far, speed. uN: sway, twinkle, fade, strength. uW: arms, twist, spin, low.
export const PARTICLE_VERTEX = /* glsl */ `
attribute vec4 seed; attribute vec2 corner;
uniform float uTime; uniform vec2 uRes, uDir; uniform int uPath, uLook; uniform vec4 uM, uN, uW;
varying vec2 vC; varying float vA, vZ, vLife, vTurn;
void main(){
  float m = min(uRes.x, uRes.y); vec2 half_ = .5*uRes/m;
  float z = pow(seed.z, uM.z), t = uTime, life = 0.; vec2 p, dir = uDir;
  float size = uM.x*mix(1. - uM.y, 1., z);
  float sway = sin(t*(.5 + seed.w*.8) + seed.y*40.)*.05*uN.x;
  if (uPath == 0) {
    vec2 side = vec2(-dir.y, dir.x);
    float len = 2.*(abs(half_.x*dir.x) + abs(half_.y*dir.y)) + .24;
    float wide = 2.*(abs(half_.x*dir.y) + abs(half_.y*dir.x)) + .2;
    life = fract(seed.y + t*uM.w*mix(.45, 1.3, z)*(.85 + .3*seed.w)/len);
    p = dir*(life - .5)*len + side*((seed.x - .5)*wide + sway*(1. + life));
  } else if (uPath == 1) {
    life = fract(seed.y*7.7 + t*uM.w*(.1 + .1*seed.w));
    vec2 at = vec2(seed.x, uW.w > .5 ? pow(seed.w, 1.6)*.2 : fract(seed.y*13.7));
    p = (at - .5)*2.*half_ + vec2(sin(t*.31*(1. + seed.w) + seed.x*50.), cos(t*.23*(1. + seed.z) + seed.y*50.))*.12*uN.x;
  } else if (uPath == 2) {
    life = fract(seed.x + t*(.035 + .045*seed.z)*max(uW.z, .05)*uM.w);
    float r = mix(1.7, .12, pow(life, .75)), arm = floor(seed.y*uW.x);
    float a = (6.2831853*arm - log(r)*uW.y*3. - t*uW.z)/uW.x + (seed.z - .5)*.5/uW.x;
    p = vec2(cos(a), sin(a))*r; size *= 1.25 - life*.5;
  } else {
    float reach = length(half_ + vec2(0., .8)) + .05, a = seed.x*6.2831853 + t*uM.w*.02;
    p = vec2(0., .8) + vec2(cos(a), sin(a))*sqrt(seed.y)*reach; life = .5;
  }
  float tw = 1. - uN.y*.75*(.5 + .5*sin(t*(.6 + seed.w*2.4) + seed.z*90.));
  float fade = uN.z > .5 ? smoothstep(0., .1, life)*smoothstep(1., .55, life) : 1.;
  vA = uN.w*tw*fade*(uLook == 2 ? mix(.16, 1., z)*(.6 + .4*seed.w) : mix(.35, 1., z));
  vC = corner; vZ = fract(seed.w*7.13); vLife = life;
  vTurn = t*(.4 + seed.w)*(seed.x > .5 ? 1. : -1.) + seed.y*6.28;
  vec2 off;
  if (uLook == 2) off = dir*corner.y*size + vec2(-dir.y, dir.x)*corner.x*max(size*.02, .7/m);
  else {
    float grow = uLook == 3 ? life : (uLook == 0 ? 3. : 1.);
    off = corner*max(size*.5*grow, 1.6/m)*(uLook == 3 ? vec2(1., .32) : vec2(1.));
  }
  gl_Position = vec4((p + off)*2.*m/uRes, 0., 1.);
}`;

export const PARTICLE_FRAGMENT = /* glsl */ `
uniform vec3 uA, uB; uniform int uLook; varying vec2 vC; varying float vA, vZ, vLife, vTurn;
${SPARKLE}
void main(){
  float a, d = length(vC); vec3 c = mix(uA, uB, vZ);
  if (uLook == 0) a = sparkle(vC*.5 + .5, smoothstep(.85, 1., vZ))*1.3;
  else if (uLook == 1) a = smoothstep(1., 0., d);
  else if (uLook == 2) a = smoothstep(1., .25, abs(vC.x))*smoothstep(-1., .8, vC.y)*smoothstep(1., .8, vC.y);
  else if (uLook == 3) a = smoothstep(.16, 0., abs(d - .84))*step(0., vC.y)*2.;
  else {
    float s = sin(vTurn), k = cos(vTurn); vec2 q = mat2(k, -s, s, k)*vC;
    q.x /= .35 + .3*abs(sin(vTurn*1.7));
    float w = .8*(1. - q.y*q.y);
    a = smoothstep(w, w - .25, abs(q.x))*step(abs(q.y), 1.);
    c *= .75 + .35*q.y + .2*smoothstep(.08, 0., abs(q.x));
  }
  a = min(a*vA, 1.5); gl_FragColor = vec4(c*a, min(a, 1.));
}`;
