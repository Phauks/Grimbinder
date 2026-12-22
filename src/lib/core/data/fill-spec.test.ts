import { describe, expect, it } from 'vitest';
import type { FieldSpec } from './field-spec.ts';
import { filled } from './fill-spec.ts';

const spec = {
	kind: 'object',
	fields: [
		{ key: 'name', spec: { kind: 'string' } },
		{ key: 'size', spec: { kind: 'integer' } },
		{ key: 'tone', spec: { kind: 'enum', values: ['blue', 'red'] } },
		{ key: 'tags', spec: { kind: 'strings' } },
		{ key: 'note', spec: { kind: 'string' }, optional: true }
	]
} as const satisfies FieldSpec;

describe('filled', () => {
	const blank = { name: '', size: 0, tone: 'blue', tags: [] };

	it('leaves what is missing or of another kind blank', () => {
		expect(filled(spec, undefined)).toEqual(blank);
		expect(filled(spec, { name: 3, size: 'two', tone: 'green', tags: 'a' })).toEqual(blank);
	});

	it('keeps what is written, and an optional part only when it is there', () => {
		const written = { name: 'Royals', size: 4, tone: 'red', tags: ['a'], note: 'n' };
		expect(filled(spec, written)).toEqual(written);
		expect(filled(spec, { ...written, note: undefined })).not.toHaveProperty('note');
	});
});
