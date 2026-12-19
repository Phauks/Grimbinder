import { describe, expect, it } from 'vitest';
import {
	isLaurelFile,
	laurelFile,
	readLaurelFile,
	readWreath,
	wreathCode,
	wreathOfCode
} from './laurel-file.ts';
import type { Wreath } from './laurel.ts';
import fixtures from './laurels.fixture.json';

// Trevor (2026-12-18): "Laurels should be moved to workshop". A laurel file holds only the
// settings of a wreath the app draws itself.

const olive = fixtures.find((f) => f.id === 'olive')!;

describe('laurel files', () => {
	it.each(fixtures.map((f) => [f.id, f] as const))('reads Wildheart %s', (_, file) => {
		const read = readLaurelFile(file);
		expect(read.ok).toBe(true);
		if (read.ok) expect(laurelFile(read.laurel)).toEqual(file);
	});

	it('says what is wrong with a file', () => {
		expect(isLaurelFile({ kind: 'laurel' })).toBe(true);
		expect(readLaurelFile({ kind: 'art-pack' })).toEqual({ ok: false, problem: 'not-laurel' });
		expect(readLaurelFile({ ...olive, format: 2 })).toMatchObject({ problem: 'other-format' });
		expect(readLaurelFile({ ...olive, id: 'Bad Id' })).toMatchObject({ problem: 'no-id' });
		expect(readLaurelFile({ ...olive, name: ' ' })).toMatchObject({ problem: 'no-name' });
		expect(readLaurelFile({ ...olive, name: 'x'.repeat(61) })).toMatchObject({
			problem: 'too-long',
			where: 'name'
		});
	});

	it('keeps each setting within its limits, and leaves out anything else', () => {
		const wreath = olive.wreath;
		expect(readWreath({ ...wreath, nodes: 41 })).toBeUndefined();
		expect(readWreath({ ...wreath, nodes: 4.5 })).toBeUndefined();
		expect(readWreath({ ...wreath, shape: 'rose' })).toBeUndefined();
		expect(readWreath({ ...wreath, length: '9' })).toBeUndefined();
		expect(readWreath({ ...wreath, fruit: { ...wreath.fruit, paint: 'red' } })).toBeUndefined();
		const { width: _width, ...noWidth } = wreath;
		void _width;
		expect(readWreath(noWidth)).toBeUndefined();
		expect(readWreath({ ...wreath, draw: 'M0 0' })).not.toHaveProperty('draw');
	});

	it('turns away a wreath that reaches past the token or into the face', () => {
		const huge = { ...olive, wreath: { ...olive.wreath, length: 20, outerAngle: 80 } };
		expect(readLaurelFile(huge)).toMatchObject({ ok: false, problem: 'outside' });
		const inward = {
			...olive,
			wreath: { ...olive.wreath, stemRadius: 36, innerAngle: 80, length: 20 }
		};
		expect(readLaurelFile(inward)).toMatchObject({ ok: false, problem: 'outside' });
	});

	it('names a wreath by a code that reads back the same, and nothing else', () => {
		for (const file of fixtures) {
			const wreath = readWreath(file.wreath) as Wreath;
			const code = wreathCode(wreath);
			expect(code).toMatch(/^w_[a-z0-9_.]+$/);
			expect(wreathOfCode(code)).toEqual(wreath);
		}
		const code = wreathCode(readWreath(olive.wreath) as Wreath);
		expect(wreathOfCode(code.replace('_15_', '_15.0_'))).toBeUndefined();
		expect(wreathOfCode(code.replace('_15_', '_99_'))).toBeUndefined();
		expect(wreathOfCode(`${code}_x`)).toBeUndefined();
		expect(wreathOfCode('w_laurel')).toBeUndefined();
	});
});
