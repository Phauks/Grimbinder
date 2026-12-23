/**
 * The file guide says what the app's own checks do (Trevor, 2026-12-22): each kind's example is
 * a file those checks take, a required field can't be left out of it, an optional one can, and
 * every field the example holds has a row.
 */
import { describe, expect, it } from 'vitest';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { checkSharedFile, SHARED_KINDS, type SharedKind } from '#lib/core/modes/shared-file.ts';
import { readAnyGameFile } from '#lib/core/modes/kept-files.ts';
import { fitsKind } from '../workshop.ts';
import { FILE_GUIDES } from './index.ts';

const data = committedGameData();

/** Every problem the app finds in a `kind` file; a game's is what Import lists too. */
function problems(kind: SharedKind, file: unknown): string[] {
	if (!fitsKind(kind, file)) return ['not this kind'];
	const checked = checkSharedFile(kind, file, data);
	if (!checked.ok) return checked.issues;
	if (kind !== 'game') return [];
	const read = readAnyGameFile(file);
	return read.ok ? [] : read.issues;
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

describe.each(SHARED_KINDS)('the guide to a %s file', (kind) => {
	const guide = FILE_GUIDES[kind];
	const top = guide.objects.find((o) => o.path === '');

	it('has an example the app takes', () => {
		expect(problems(kind, guide.example)).toEqual([]);
	});

	it('says what every object and field means', () => {
		const silent = guide.objects.flatMap((o) => [
			...(o.about ? [] : [o.path]),
			...[...o.fields, ...o.kinds.flatMap((k) => k.fields)]
				.filter((f) => !f.about || !f.type)
				.map((f) => `${o.path}.${f.name}`)
		]);
		expect(silent).toEqual([]);
		const paths = guide.objects.map((o) => o.path);
		expect(paths.filter((p, i) => paths.indexOf(p) !== i)).toEqual([]);
	});

	it.runIf(top)('asks for exactly the fields the app refuses a file without', () => {
		const file = guide.example as Json;
		const wrong = top!.fields.flatMap((field) => {
			if (!(field.name in file)) return field.required ? [`${field.name}: not in the example`] : [];
			const without = Object.fromEntries(
				Object.entries(file).filter(([key]) => key !== field.name)
			);
			const refused = problems(kind, without).length > 0;
			return refused === field.required ? [] : [`${field.name}: refused ${refused}`];
		});
		expect(wrong).toEqual([]);
	});

	it.runIf(top)('has a row for every field the example holds', () => {
		const at = new Map(guide.objects.map((o) => [o.path, o]));
		const unlisted = (value: unknown, path: string): string[] => {
			if (Array.isArray(value)) return value.flatMap((v) => unlisted(v, path));
			const object = at.get(path);
			if (!object || !isObject(value)) return [];
			const kind = object.kinds.find((k) => k.kind === value.kind);
			const fields = [...object.fields, ...(kind ? [{ name: 'kind' }, ...kind.fields] : [])];
			return Object.entries(value).flatMap(([key, v]) => {
				const here = path ? `${path}.${key}` : key;
				return fields.some((f) => f.name === key) ? unlisted(v, here) : [here];
			});
		};
		expect(unlisted(guide.example, '')).toEqual([]);
	});
});
