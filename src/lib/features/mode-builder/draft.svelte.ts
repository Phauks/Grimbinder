/**
 * The mode file on the Mode builder, kept on this device on every change, as the Character
 * builder keeps its character. `editing` is the id of the custom mode or rule it was opened
 * from, so Save replaces that one and Delete removes it. `tests` is its tests file (M100), kept
 * beside the file as a Workshop item keeps it. `inside` is the mode or rule of a game of one's own
 * that is open on the builder, by its place in the game's file. The key carries a version; a stored
 * draft that no longer reads starts again empty.
 */
import { emptyFile } from '#lib/core/modes/index.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:mode-builder:v1';

export interface ModeDraft {
	file: Record<string, unknown>;
	editing?: string;
	/** Its tests file as written; left out when it has none. */
	tests?: unknown;
	inside?: number;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

function parse(raw: unknown): ModeDraft {
	if (!isObject(raw) || !isObject(raw.file)) return { file: emptyFile() };
	return {
		file: raw.file,
		...(typeof raw.editing === 'string' ? { editing: raw.editing } : {}),
		...(raw.tests === undefined ? {} : { tests: raw.tests }),
		...(typeof raw.inside === 'number' ? { inside: raw.inside } : {})
	};
}

/** The draft with one optional field set, or left out when undefined. */
function withField<K extends 'editing' | 'tests' | 'inside'>(
	d: ModeDraft,
	key: K,
	value: ModeDraft[K]
) {
	const next: ModeDraft = { ...d };
	if (value === undefined) delete next[key];
	else next[key] = value;
	return next;
}

let draft = $state.raw<ModeDraft>(readParsed(KEY, parse));

function set(next: ModeDraft) {
	draft = next;
	// Storage blocked: the draft stays for this visit only.
	writeStored(KEY, next);
}

export const modeDraft = {
	get current(): ModeDraft {
		return draft;
	},
	setFile(file: Record<string, unknown>) {
		set({ ...draft, file });
	},
	replace(next: ModeDraft) {
		set(next);
	},
	setEditing(id: string | undefined) {
		set(withField(draft, 'editing', id));
	},
	setTests(tests: unknown) {
		set(withField(draft, 'tests', tests));
	},
	setInside(at: number | undefined) {
		set(withField(draft, 'inside', at));
	},
	clear() {
		set({ file: emptyFile() });
	}
};

/** A draft with nothing typed yet: Open needn't ask before replacing it. */
export function isEmptyDraft(d: ModeDraft): boolean {
	const f = d.file;
	return (
		!d.editing &&
		d.tests === undefined &&
		!f.id &&
		!f.name &&
		(!isObject(f.setup) || Object.keys(f.setup).length === 0) &&
		(!Array.isArray(f.sources) || f.sources.length === 0)
	);
}
