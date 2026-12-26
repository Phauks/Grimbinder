import { describe, expect, it } from 'vitest';
import { checkShader, MAX_SHADER_CHARS, MAX_SHADER_WORK } from './shader-check.ts';
import { SHADERS } from './shaders.test-support.ts';

const draw = (body: string, before = '') =>
	`${before}\nvec4 draw(vec2 p, float t) { ${body} return vec4(1.0); }`;
const problem = (source: string, settings?: string[]) => {
	const check = checkShader(source, settings);
	return check.ok ? undefined : `${check.line}: ${check.problem}`;
};
const written = (source: string, settings?: string[]) => {
	const check = checkShader(source, settings);
	if (!check.ok) throw new Error(check.problem);
	return check.glsl;
};
const LOOP = 'A loop must read like';

describe('checkShader', () => {
	it.each(Object.entries(SHADERS))('lets %s through', (_, { code, settings }) => {
		const check = checkShader(
			code,
			settings.map(({ id }) => id)
		);
		expect(check).toMatchObject({ ok: true });
		expect(check.ok && check.work).toBeLessThan(MAX_SHADER_WORK);
	});

	it.each([
		['one with no end', 'while (true) {}', '“while”'],
		['do', 'do { p += 0.1; } while (true);', '“do”'],
		['too many rounds', 'for (int i = 0; i < 99999; i++) { p += 0.1; }', '256 times at most'],
		[
			'too much work in all',
			'for (int i = 0; i < 99; i++) { for (int j = 0; j < 99; j++) { p += 0.1; } }',
			'% of the work allowed'
		],
		['a count from elsewhere', 'int n = 9; for (int i = 0; i < n; i++) {}', LOOP],
		['a count in eights', 'for (int i = 0100; i < 100; i++) {}', LOOP],
		['steps of nothing', 'for (float i = 0.0; i < 1.0; i += 0.0) {}', LOOP],
		['no braces', 'for (int i = 0; i < 9; i++) p += 0.1;', 'needs { }'],
		['its count set back', 'for (int i = 0; i < 9; i++) { i = 0; }', 'can’t change its own count'],
		['its count taken down', 'for (int i = 0; i < 9; i++) { --i; }', 'can’t change its own count'],
		['its count in brackets', 'for (int i = 0; i < 9; i++) { (i) = 0; }', 'needs a name beside it'],
		[
			'its count in brackets taken down',
			'for (int i = 0; i < 9; i++) { (i)--; }',
			'needs a name beside it'
		],
		[
			'its count in brackets after',
			'for (int i = 0; i < 9; i++) { --(i); }',
			'needs a name beside it'
		]
	])('refuses a loop with %s', (_, body, says) => {
		expect(problem(draw(body))).toContain(says);
	});

	it('adds up calls inside calls, so functions can’t multiply the work unseen', () => {
		const doubling = Array.from(
			{ length: 14 },
			(_, i) => `float f${i + 1}(float x) { return f${i}(x) + f${i}(x); }`
		).join('\n');
		expect(problem(draw('', `float f0(float x) { return x * x; }\n${doubling}`))).toMatch(
			/% of the work allowed/
		);
		expect(problem(draw('', 'float f(float x) { return f(x); }'))).toContain('no “f” to call');
	});

	it.each([
		['a rule for the compiler', '#define for if\n', '“#”'],
		['a line joined to the next', '// a \\\n\\\n', '“\\”'],
		['a list', 'const float a[9999] = 1.0;', 'Lists can’t be used'],
		['a value handed back', 'void f(inout int x) { x = 0; }', '“inout”'],
		['an input of the app’s', 'uniform float uTime;', '“uniform”'],
		['a name that is taken', 'float snoise(vec3 q) { return 0.0; }', 'already taken'],
		['a line on its own', 'p = 1.0;', 'Only const lines and functions']
	])('refuses %s', (_, before, says) => {
		expect(problem(draw('', before))).toContain(says);
	});

	it('refuses what it can’t call, and says on which line', () => {
		expect(problem(draw('texture2D(map, p);'))).toBe('2: There’s no “texture2D” to call');
		expect(problem('')).toContain('It needs vec4 draw');
		expect(problem('vec4 draw(vec2 p, float t) {')).toContain('never closed');
		expect(problem(`//${'x'.repeat(MAX_SHADER_CHARS)}`)).toContain('longer than');
		expect(problem(`${'float a('.repeat(30)}`)).toContain('Too many brackets');
	});

	it('counts sums between grids of numbers as the many they are', () => {
		const work = (type: string) => {
			const check = checkShader(
				draw(`${type} m = ${type}(1.0); for (int i = 0; i < 50; i++) { m = m * m; }`)
			);
			return check.ok ? check.work : 0;
		};
		expect(work('mat4')).toBeGreaterThan(4 * work('float'));
	});

	it('writes the words out itself, with every name of the shader’s own changed', () => {
		const glsl = written(
			'/* note */ float wave(vec2 q) { return q.x * gl_FragCoord; }\n// another\nvec4 draw(vec2 p, float t) {\n  return vec4(wave(p), mix(uTime, ruby, 1.0f), 1.0, 1.0);\n}',
			['ruby']
		);
		expect(glsl).not.toMatch(/note|another/);
		expect(glsl.replace(/ +/g, ' ').trim()).toBe(
			'float a_wave ( vec2 a_q ) { return a_q . x * a_gl_FragCoord ; }\n\nvec4 a_draw ( vec2 a_p , float a_t ) {\nreturn vec4 ( a_wave ( a_p ) , mix ( a_uTime , a_ruby , 1.0 ) , 1.0 , 1.0 ) ;\n}'
		);
	});
});
