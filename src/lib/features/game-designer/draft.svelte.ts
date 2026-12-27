/**
 * The mode file on the Game designer, kept on this device on every change, as the Character
 * builder keeps its character. `editing` is the id of the custom mode or rule it was opened
 * from, so Save replaces that one and Delete removes it. `tests` is its tests file (M100), kept
 * beside the file as a Workshop item keeps it. `inside` is the mode or rule of a game of one's own
 * that is open on the builder, by its place in the game's file. The key carries a version; a stored
 * draft that no longer reads starts again empty.
 */
import { pathOf, type Place, placeOf } from '#lib/core/drafts/steps.ts';
import { emptyFile } from '#lib/core/modes/builder.ts';
import { sharedDraft } from '#lib/features/drafts/shared-draft.svelte.ts';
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

interface Parked {
	parts: Record<string, unknown>;
	tests?: unknown;
}

let draft = $state.raw<ModeDraft>(readParsed(KEY, parse));

/**
 * The parts and tests the file had before it changed how it is played, by how that was, so changing back
 * finds them as they were. Kept for this visit, until another file is opened.
 */
// Read only as the way of playing changes, so nothing needs to follow it.
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const parked = new Map<string, Parked>();

function set(next: ModeDraft) {
	draft = next;
	// Storage blocked: the draft stays for this visit only.
	writeStored(KEY, next);
}

/** The mode or rule open in a draft edited with others, found again when they add or move one. */
let sharedInside = $state.raw<Place>();
const shared = $derived.by((): ModeDraft | undefined => {
	const open = sharedDraft.draft;
	if (!open) return undefined;
	const inside = sharedInside && pathOf(open.file, sharedInside)?.at(-1);
	return {
		file: open.file,
		...(open.tests === undefined ? {} : { tests: open.tests }),
		...(typeof inside === 'number' ? { inside } : {})
	};
});

/** The file on the designer: this device's own, or the one it edits with others while it does. */
export const modeDraft = {
	get current(): ModeDraft {
		return shared ?? draft;
	},
	setFile(file: Record<string, unknown>) {
		if (shared) sharedDraft.change({ file });
		else set({ ...draft, file });
	},
	replace(next: ModeDraft) {
		parked.clear();
		if (shared) sharedDraft.change({ file: next.file, tests: next.tests });
		else set(next);
	},
	/** Which saved one it is; a shared draft is none of them. */
	setEditing(id: string | undefined) {
		if (!shared) set(withField(draft, 'editing', id));
	},
	setTests(tests: unknown) {
		if (shared) sharedDraft.change({ tests });
		else set(withField(draft, 'tests', tests));
	},
	setInside(at: number | undefined) {
		if (!shared) set(withField(draft, 'inside', at));
		else sharedInside = at === undefined ? undefined : placeOf(shared.file, ['modesAndRules', at]);
	},
	/** Opens a Workshop item's draft to edit with others; this device's own waits meanwhile. */
	share(item: string) {
		parked.clear();
		sharedInside = undefined;
		sharedDraft.open(item);
	},
	/** Back to this device's own. */
	unshare() {
		parked.clear();
		sharedDraft.leave();
	},
	/** Puts parts aside under `key`; `parked` gives them back. */
	park(key: string, aside: Parked) {
		parked.set(key, aside);
	},
	parked: (key: string) => parked.get(key),
	clear() {
		if (shared) return;
		parked.clear();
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
		(!isObject(f.game) || Object.keys(f.game).length === 0) &&
		(!Array.isArray(f.sources) || f.sources.length === 0)
	);
}
