import { describe, expect, it } from 'vitest';
import { FIRST_SHADER } from '#lib/core/backgrounds/shader-layer.ts';
import { SHADERS } from '#lib/core/backgrounds/shaders.test-support.ts';
import { compileProblem, shaderText } from './shader-text.ts';

const shader = (code: string) => ({ code, settings: FIRST_SHADER.settings });

describe('what a graphics card makes of a shader', () => {
	it.each([['the first one', FIRST_SHADER] as const, ...Object.entries(SHADERS)])(
		'compiles %s',
		(_, { code, settings }) => {
			expect(compileProblem({ code, settings })).toBeUndefined();
		}
	);

	it('says which line is wrong, in the shader’s own names', () => {
		const wrong = compileProblem(
			shader('// one\nvec4 draw(vec2 p, float t) {\n  float x = nothing;\n  return vec4(x);\n}')
		);
		expect(wrong?.line).toBe(3);
		expect(wrong?.problem).toMatch(/'nothing'/);
	});

	it('is given nothing at all of one the check refuses', () => {
		expect(shaderText(shader('vec4 draw(vec2 p, float t) { while (true) {} }'))).toBeUndefined();
	});
});
