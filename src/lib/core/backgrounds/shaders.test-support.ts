/** Shaders no set of layers could make (M201), which the checks must let through. */
import { colour, range } from './params.ts';
import type { ShaderSource } from './shader-layer.ts';

export const SHADERS: Record<string, ShaderSource> = {
	glass: {
		settings: [
			colour('ruby', 'First glass', '#a3123a'),
			colour('sea', 'Second glass', '#0f5f8c'),
			colour('gold', 'Third glass', '#d99a2b'),
			range('panes', 'Panes', 5, [2, 9, 0.5], 'count'),
			range('light', 'Light', 0.9, [0.2, 1.5, 0.05], 'percent')
		],
		code: `// Each pane is the ground nearest one point.
vec2 point(vec2 cell, float t) {
  vec2 h = vec2(hash(cell), hash(cell + 41.0));
  return 0.5 + 0.38 * sin(t * 0.12 + 6.283 * h);
}

vec4 draw(vec2 p, float t) {
  vec2 q = p * panes, cell = floor(q), f = fract(q);
  float near = 9.0, next = 9.0;
  vec2 best = cell;
  for (int y = 0; y < 3; y++) {
    for (int x = 0; x < 3; x++) {
      vec2 o = vec2(float(x), float(y)) - 1.0;
      float d = length(o + point(cell + o, t) - f);
      if (d < near) { next = near; near = d; best = cell + o; }
      else next = min(next, d);
    }
  }
  float pick = hash(best + 7.0);
  vec3 glass = mix(ruby, sea, step(0.38, pick));
  glass = mix(glass, gold, step(0.78, pick));
  float sun = exp(-2.2 * length(p - vec2(0.35, 0.3)));
  float ripple = 0.8 + 0.4 * fbm(vec3(p * 9.0, 1.0), 3);
  float lead = smoothstep(0.03, 0.09, next - near);
  vec3 col = glass * ripple * light * (0.35 + 1.3 * sun);
  return vec4(col * lead + 0.015, 1.0);
}`
	},
	hall: {
		settings: [
			colour('stone', 'Stone', '#6b5a4c'),
			colour('flame', 'Candlelight', '#ff9a3c'),
			range('pace', 'Walking pace', 0.35, [0, 1.5, 0.05], 'times'),
			range('gap', 'Between columns', 3, [2, 5, 0.25], 'count')
		],
		code: `// How far a point is from the nearest stone.
float hall(vec3 q) {
  float z = mod(q.z, gap) - 0.5 * gap;
  float column = length(vec2(abs(q.x) - 1.5, z)) - 0.28;
  float base = max(length(vec2(abs(q.x) - 1.5, z)) - 0.42, abs(q.y + 1.0) - 0.16);
  float vault = 1.9 - length(vec2(q.x, max(q.y, 0.0)));
  float ribs = max(1.75 - length(vec2(q.x, max(q.y, 0.0))), abs(z) - 0.12);
  float ground = q.y + 1.0;
  return min(min(min(column, base), max(min(vault, ground), -9.0)), max(ribs, -0.2));
}

vec4 draw(vec2 p, float t) {
  vec3 eye = vec3(0.12 * sin(t * 0.2), 0.0, t * pace);
  vec3 ray = normalize(vec3(p, 0.95));
  float far = 0.0;
  for (int i = 0; i < 56; i++) {
    far += 0.85 * hall(eye + ray * far);
  }
  vec3 at = eye + ray * far;
  vec2 e = vec2(0.01, 0.0);
  float d = hall(at);
  vec3 n = normalize(vec3(hall(at + e.xyy), hall(at + e.yxy), hall(at + e.yyx)) - d);
  float z = (floor(at.z / gap) + 0.5) * gap;
  vec3 candle = vec3(sign(at.x) * 1.05, 0.25, z) - at;
  float glow = max(0.0, dot(n, normalize(candle))) / (0.35 + dot(candle, candle));
  float rough = 0.7 + 0.6 * fbm(at * 3.0, 3);
  vec3 col = stone * rough * (flame * glow * 1.6 + 0.05);
  return vec4(mix(col, flame * 0.05, 1.0 - exp(-0.11 * far)), 1.0);
}`
	}
};
