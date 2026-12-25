/**
 * The text a graphics card is given for a shader someone wrote (core/backgrounds/shader-check.ts):
 * only what the check wrote out, between lines of ours. Made again from the code each time it is
 * drawn, so nothing that says a shader was checked is ever taken on trust.
 */
import { shaderName } from '#lib/core/backgrounds/shader-check.ts';
import { shaderCheck, type ShaderSource } from '#lib/core/backgrounds/shader-layer.ts';
import { NOISE } from './noise.ts';

const GLSL = { colour: 'vec3', range: 'float', toggle: 'bool' } as const;

const headOf = (settings: ShaderSource['settings']) => `
uniform float uTime; uniform vec2 uRes;
${settings.map(({ id, type }) => `uniform ${GLSL[type]} ${shaderName(id)};`).join('\n')}
${NOISE}
`;

/** Premultiplied, and as light rather than as the number shown, for LIMIT. */
const DRAW = `
void main(){
  vec4 c = ${shaderName('draw')}((gl_FragCoord.xy - .5*uRes)/min(uRes.x, uRes.y), uTime);
  if (any(isnan(c)) || any(isinf(c))) c = vec4(0.);
  c = clamp(c, 0., 1.);
  gl_FragColor = vec4(pow(c.rgb*c.a, vec3(2.2)), c.a);
}`;

/** The whole shader, or undefined when its code doesn't pass. */
export function shaderText(shader: ShaderSource): string | undefined {
	const check = shaderCheck(shader);
	return check.ok ? `${headOf(shader.settings)}${check.glsl}\n${DRAW}` : undefined;
}

/**
 * What moves from the last picture towards the new one, by at most `uMost` for each dot, so a
 * shader can't flash however fast it changes (LIGHT_A_SECOND in ShaderLayer.svelte).
 */
export const LIMIT = `
uniform sampler2D uNew, uOld; uniform vec2 uRes; uniform float uMost;
void main(){
  vec2 u = gl_FragCoord.xy/uRes;
  vec4 o = texture2D(uOld, u), n = texture2D(uNew, u);
  gl_FragColor = o + clamp(n - o, -uMost, uMost);
}`;

let tester: WebGL2RenderingContext | null | undefined;

/**
 * What a graphics card says is wrong with a shader that passed the check, such as a number where
 * a colour belongs, with its line; undefined when it compiles, or where there is no WebGL to ask.
 * Compiled only, never drawn.
 */
export function compileProblem(
	shader: ShaderSource
): { line: number; problem: string } | undefined {
	if (typeof document === 'undefined') return undefined;
	const text = shaderText(shader);
	tester ??= document.createElement('canvas').getContext('webgl2');
	if (!text || !tester || tester.isContextLost()) return undefined;
	const made = tester.createShader(tester.FRAGMENT_SHADER);
	if (!made) return undefined;
	const lead = `#version 300 es
precision highp float; precision highp int; out vec4 drawn;`;
	tester.shaderSource(made, `${lead}${text.replace('gl_FragColor =', 'drawn =')}`);
	tester.compileShader(made);
	const passed = tester.getShaderParameter(made, tester.COMPILE_STATUS) as boolean;
	const log = passed ? '' : (tester.getShaderInfoLog(made) ?? '');
	tester.deleteShader(made);
	if (passed) return undefined;
	const [, line = '1', problem = log] = /ERROR: \d+:(\d+): ([^\n]*)/.exec(log) ?? [];
	const before = `${lead}${headOf(shader.settings)}`.split('\n').length - 1;
	const last = shader.code.split('\n').length;
	return {
		line: Math.min(last, Math.max(1, Number(line) - before)),
		// The names the check gave the shader's own words are taken off again.
		problem: problem
			.replace(/\ba_(\w)/g, '$1')
			.replaceAll('\0', '')
			.trim()
	};
}
