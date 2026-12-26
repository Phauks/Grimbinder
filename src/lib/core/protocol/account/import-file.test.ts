import { describe, expect, it } from 'vitest';
import type { ProfileDoc } from './account-protocol.ts';
import { fileOf, planImport, readAccountExport } from './import-file.ts';

const doc = (id: string, body: unknown): ProfileDoc => ({
	kind: 'script',
	id,
	rev: 1,
	updatedAt: 1,
	deleted: false,
	body
});

describe('readAccountExport', () => {
	it('reads the documents of a Download my data file, old or new', () => {
		const file = { user: {}, docs: [doc('a', { name: 'One' })] };
		const expected = {
			ok: true,
			docs: [{ kind: 'script', id: 'a', body: { name: 'One' } }],
			unknown: 0,
			files: {}
		};
		expect(readAccountExport(file)).toEqual(expected);
		expect(readAccountExport({ format: 'grimbinder-account', version: 1, ...file })).toEqual(
			expected
		);
	});
	it('counts kinds this version does not know, and leaves out deleted items', () => {
		const file = {
			docs: [
				{ ...doc('a', {}), kind: 'mystery' },
				{ ...doc('b', {}), deleted: true }
			]
		};
		expect(readAccountExport(file)).toMatchObject({ docs: [], unknown: 1 });
	});
	it('refuses other files and files from a newer version', () => {
		expect(readAccountExport([])).toEqual({ ok: false, reason: 'not-export' });
		expect(readAccountExport({ format: 'other', docs: [] })).toEqual({
			ok: false,
			reason: 'not-export'
		});
		expect(readAccountExport({ version: 3, docs: [] })).toEqual({ ok: false, reason: 'newer' });
	});
});

it("finds a picture's or sound's bytes for its document, and says when they are missing", () => {
	const hash = 'a'.repeat(64);
	const files = { [hash]: 'aGk=' };
	const media = (file: string) => ({ kind: 'media' as const, id: 'art-a', body: { file } });
	expect(fileOf(media(hash), files)).toEqual({ hash, bytes: new Uint8Array([104, 105]) });
	expect(fileOf(media('b'.repeat(64)), files)).toBeNull();
	expect(fileOf({ kind: 'script', id: 'a', body: {} }, files)).toBeUndefined();
});

describe('planImport', () => {
	const ids = () => {
		let n = 0;
		return () => `new-${++n}`;
	};
	it('adds what is missing, skips what is already there, and never replaces', () => {
		const existing = [doc('a', { name: 'One' }), doc('b', { name: 'Two' })];
		const plan = planImport(
			[
				{ kind: 'script', id: 'a', body: { name: 'One' } },
				{ kind: 'script', id: 'b', body: { name: 'Two, changed' } },
				{ kind: 'script', id: 'c', body: { name: 'Three' } }
			],
			() => existing,
			ids()
		);
		expect(plan).toEqual({
			same: 1,
			add: [
				{ kind: 'script', id: 'new-1', body: { name: 'Two, changed' } },
				{ kind: 'script', id: 'c', body: { name: 'Three' } }
			]
		});
	});
	it('combines a kind that merges with the item of the same id instead of adding a copy', () => {
		const existing = [{ ...doc('labels', { tags: ['a'] }), kind: 'library-labels' as const }];
		const union = (mine: unknown, theirs: unknown) => ({
			tags: [
				...new Set([...(mine as { tags: string[] }).tags, ...(theirs as { tags: string[] }).tags])
			]
		});
		const merge = (kind: string) => (kind === 'library-labels' ? union : undefined);
		const add = planImport(
			[{ kind: 'library-labels', id: 'labels', body: { tags: ['b'] } }],
			() => existing,
			ids(),
			merge
		);
		expect(add).toEqual({
			same: 0,
			add: [{ kind: 'library-labels', id: 'labels', body: { tags: ['a', 'b'] } }]
		});
		const nothing = planImport(
			[{ kind: 'library-labels', id: 'labels', body: { tags: [] } }],
			() => existing,
			ids(),
			merge
		);
		expect(nothing).toEqual({ same: 1, add: [] });
	});
});
