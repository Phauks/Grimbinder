/**
 * Two versions of a JSON file compared line by line (Trevor, 2026-12-27): the lines as
 * `shortJson` lays them out, what changed within a line, and which part of the file each
 * change belongs to.
 */
import { textHash } from './hash.ts';
import { diffLines } from './line-diff.ts';
import { shortJsonLines, type JsonLine } from './short-json.ts';

export interface DiffPiece {
	text: string;
	changed?: true;
}

export interface DiffCell {
	/** The line's number in its own version, from 1. */
	line: number;
	pieces: DiffPiece[];
	/** The pictures held in the line, as their `data:` addresses. */
	pictures?: string[];
}

/** The part of a file a change is in: `characters` and the one's name, say. */
export interface DiffPart {
	group: string;
	name?: string;
}

export type DiffRow =
	| { kind: 'part'; part: DiffPart }
	| { kind: 'gap'; count: number }
	| { kind: 'same'; before: DiffCell; after: DiffCell }
	| { kind: 'change'; before?: DiffCell; after?: DiffCell };

export interface JsonDiff {
	rows: DiffRow[];
	changed: number;
	added: number;
	removed: number;
}

/** How much of a picture's `data:` address is shown before its fingerprint. */
const SHOWN = 32;

/**
 * The value with each long `data:` address cut short, its fingerprint on the end so two
 * different pictures never read the same; `found` gets what each one stood for.
 */
function shorten(value: unknown, found: Map<string, string>): unknown {
	if (typeof value === 'string') {
		if (!value.startsWith('data:') || value.length <= SHOWN * 2) return value;
		const short = `${value.slice(0, SHOWN)}… #${textHash(value)}`;
		found.set(short, value);
		return short;
	}
	if (Array.isArray(value)) return value.map((v) => shorten(v, found));
	if (typeof value !== 'object' || value === null) return value;
	return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shorten(v, found)]));
}

const SHORTENED = /data:[^"]*?… #[0-9a-f]{8}/g;

function cell(lines: JsonLine[], at: number, found: Map<string, string>, pieces?: DiffPiece[]) {
	const { text } = lines[at];
	const pictures = (text.match(SHORTENED) ?? [])
		.map((short) => found.get(short))
		.filter((data): data is string => data?.startsWith('data:image/') === true);
	const made: DiffCell = { line: at + 1, pieces: pieces ?? [{ text }] };
	if (pictures.length) made.pictures = pictures;
	return made;
}

const words = (text: string) => text.split(/(\s+|[",:{}[\]]+)/).filter(Boolean);

/** Each side of a changed line, what differs from the other marked; neighbours joined. */
function compareWords(before: string, after: string): [DiffPiece[], DiffPiece[]] {
	const a = words(before);
	const b = words(after);
	const sides: [DiffPiece[], DiffPiece[]] = [[], []];
	const put = (side: DiffPiece[], text: string, changed: boolean) => {
		const last = side.at(-1);
		if (last && Boolean(last.changed) === changed) last.text += text;
		else side.push(changed ? { text, changed: true } : { text });
	};
	for (const edit of diffLines(a, b)) {
		if (edit.kind === 'same') {
			put(sides[0], a[edit.a], false);
			put(sides[1], b[edit.b], false);
		} else if (edit.kind === 'removed') put(sides[0], a[edit.a], true);
		else put(sides[1], b[edit.b], true);
	}
	return sides;
}

const indent = (line: string) => line.search(/\S/);

/** How alike two lines are: 0 when they shouldn't sit beside each other. */
function alike(before: string, after: string): number {
	const key = /^\s*"[^"]*":/.exec(before)?.[0];
	if (key && after.startsWith(key)) return 2;
	const a = words(before).filter((w) => w.trim());
	const b = new Set(words(after));
	const shared = a.filter((w) => b.has(w)).length / Math.max(1, a.length);
	if (shared > 0.5) return shared;
	// Barely alike, they still sit together when nothing better is there.
	return indent(before) === indent(after) ? 0.01 : 0;
}

/** The most pairs of lines weighed against each other; past it they pair in order. */
const MOST_PAIRS = 250_000;

type Pair = [before?: number, after?: number];

/** A block's removed and added lines side by side, in order, the most alike together. */
function pair(removed: number[], added: number[], a: JsonLine[], b: JsonLine[]): Pair[] {
	const n = removed.length;
	const m = added.length;
	if (n * m > MOST_PAIRS)
		return Array.from({ length: Math.max(n, m) }, (_, i) => [removed[i], added[i]]);
	const score = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
	const like = removed.map((i) => added.map((j) => alike(a[i].text, b[j].text)));
	for (let i = n - 1; i >= 0; i--)
		for (let j = m - 1; j >= 0; j--)
			score[i][j] = Math.max(
				score[i + 1][j],
				score[i][j + 1],
				like[i][j] ? like[i][j] + score[i + 1][j + 1] : 0
			);
	const pairs: Pair[] = [];
	let i = 0;
	let j = 0;
	while (i < n || j < m) {
		if (i < n && j < m && like[i][j] && score[i][j] === like[i][j] + score[i + 1][j + 1])
			pairs.push([removed[i++], added[j++]]);
		else if (i < n && (j >= m || score[i][j] === score[i + 1][j]))
			pairs.push([removed[i++], undefined]);
		else pairs.push([undefined, added[j++]]);
	}
	return pairs;
}

const at = (value: unknown, key: string | number): unknown =>
	typeof value === 'object' && value !== null
		? (value as Record<string | number, unknown>)[key]
		: undefined;

/** The part of `file` that `path` is in: its list or setting, and the entry's name. */
function partAt(file: unknown, path: readonly (string | number)[]): DiffPart | undefined {
	// A game file keeps its character types, alignments and setup under `game`.
	const from = path[0] === 'game' && path.length > 1 ? 1 : 0;
	const group = path[from];
	if (typeof group !== 'string') return;
	const place = path[from + 1];
	if (typeof place !== 'number') return { group };
	const entry = at(
		path.slice(0, from + 1).reduce((value: unknown, key) => at(value, key), file),
		place
	);
	const name = [at(entry, 'name'), at(entry, 'one'), at(entry, 'id')].find(
		(n): n is string => typeof n === 'string'
	);
	return name === undefined ? { group } : { group, name };
}

/** A line as it is compared: the comma a new neighbour adds is no change. */
const bare = (line: JsonLine) => (line.text.endsWith(',') ? line.text.slice(0, -1) : line.text);

/**
 * `before` compared with `after`. With `context`, only that many same lines are kept round
 * each change, the rest counted in a gap.
 */
export function jsonDiff(before: unknown, after: unknown, context = Infinity): JsonDiff {
	const found = new Map<string, string>();
	const shortBefore = shorten(before, found);
	const shortAfter = shorten(after, found);
	const a = shortJsonLines(shortBefore);
	const b = shortJsonLines(shortAfter);
	const edits = diffLines(a.map(bare), b.map(bare));

	const near = new Uint8Array(edits.length);
	edits.forEach((edit, i) => {
		if (edit.kind === 'same' || context === Infinity) return;
		near.fill(1, Math.max(0, i - context), i + context + 1);
	});

	const out: JsonDiff = { rows: [], changed: 0, added: 0, removed: 0 };
	let gap = 0;
	let shownPart = '';
	const closeGap = () => {
		if (gap) out.rows.push({ kind: 'gap', count: gap });
		gap = 0;
	};
	for (let i = 0; i < edits.length;) {
		const edit = edits[i];
		if (edit.kind === 'same') {
			if (context !== Infinity && !near[i]) gap++;
			else {
				closeGap();
				out.rows.push({
					kind: 'same',
					before: cell(a, edit.a, found),
					after: cell(b, edit.b, found)
				});
			}
			i++;
			continue;
		}
		const removed: number[] = [];
		const added: number[] = [];
		for (let e = edits[i]; e && e.kind !== 'same'; e = edits[++i])
			if (e.kind === 'removed') removed.push(e.a);
			else added.push(e.b);
		closeGap();
		for (const [x, y] of pair(removed, added, a, b)) {
			const part =
				y === undefined ? partAt(shortBefore, a[x!].path) : partAt(shortAfter, b[y].path);
			const key = JSON.stringify(part);
			if (part && key !== shownPart) {
				out.rows.push({ kind: 'part', part });
				shownPart = key;
			}
			const [left, right] =
				x !== undefined && y !== undefined ? compareWords(a[x].text, b[y].text) : [];
			out.rows.push({
				kind: 'change',
				before: x === undefined ? undefined : cell(a, x, found, left),
				after: y === undefined ? undefined : cell(b, y, found, right)
			});
			if (x === undefined) out.added++;
			else if (y === undefined) out.removed++;
			else out.changed++;
		}
	}
	closeGap();
	return out;
}
