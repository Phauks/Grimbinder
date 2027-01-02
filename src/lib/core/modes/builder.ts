/**
 * The Game designer's form, drawn from the format guide itself (Trevor, 2026-10-31: "an
 * interactive mode creator that automatically builds and updates depending upon the actual
 * framework of the modes"; he picked a form built from the guide). Every part, kind and field
 * the guide lists (mode-guide.ts, rule-guide.ts) becomes a control here, so a part or field
 * added to the format, which `format-guide.test.ts` makes the guide describe, appears in the
 * builder with no further work. A field whose shape has no control of its own is edited as
 * JSON, so nothing in the format is ever out of reach.
 */
import { CITE, GAME_MODE_REVISION, IDS, INSTRUCTIONS, TYPES } from './guide-fields.ts';
import type { GuideField, GuideSection } from './guide-fields.ts';
import { GUIDE_TOP } from './mode-guide.ts';
import { FILE_GUIDE_SECTIONS } from './rule-guide.ts';
import { WHOLE_GAME_SECTIONS } from './types.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { CONTENT_FIELDS } from './game-contents.ts';
import { currentGame } from './games.ts';
import type { FileKind } from './file-kind.ts';

/** What the builder makes: a game mode, or a special rule that stacks on one (`fileKind`). */
export type BuildKind = FileKind;

/** How a field is edited, read from the guide's description of its type. */
export type FieldControl =
	| { kind: 'text' }
	| { kind: 'choice'; values: readonly string[] }
	| { kind: 'whole'; values?: readonly string[] }
	| { kind: 'seconds'; values: readonly string[] }
	| { kind: 'boolean' }
	| { kind: 'texts' }
	| { kind: 'numbers' }
	| { kind: 'choices'; values: readonly string[] }
	| { kind: 'characters' }
	| { kind: 'links' }
	| { kind: 'link' }
	| { kind: 'picture' }
	| { kind: 'counts' }
	| { kind: 'range' }
	/** An object of plain settings, or a list of them. */
	| { kind: 'object' | 'objects'; fields: readonly GuideField[] }
	| { kind: 'json' };

/** The guide's type wordings with a control of their own; any other is edited as JSON. */
const CONTROLS: Record<string, (field: GuideField) => FieldControl> = {
	text: (f) => (f.values?.length ? { kind: 'choice', values: f.values } : { kind: 'text' }),
	number: () => ({ kind: 'whole' }),
	'whole number': (f) => ({ kind: 'whole', ...(f.values ? { values: f.values } : {}) }),
	seconds: (f) => ({ kind: 'seconds', values: f.values ?? [] }),
	'true or false': () => ({ kind: 'boolean' }),
	'list of text': () => ({ kind: 'texts' }),
	'list of whole numbers': () => ({ kind: 'numbers' }),
	'list of character types': (f) => ({ kind: 'choices', values: f.values ?? TYPES }),
	'list of setup section names': (f) => ({ kind: 'choices', values: f.values ?? [] }),
	[IDS]: () => ({ kind: 'characters' }),
	'list of links': () => ({ kind: 'links' }),
	'https link': () => ({ kind: 'link' }),
	picture: () => ({ kind: 'picture' }),
	'object of counts by type': () => ({ kind: 'counts' }),
	'{ min, max }': () => ({ kind: 'range' })
};

/**
 * Type wordings edited as JSON on purpose: shapes too rare to need a control yet. A wording
 * in neither list fails `builder.test.ts`, so a new one is a choice, never an accident.
 */
export const JSON_TYPES: ReadonlySet<string> = new Set([
	'object',
	// Each game's id and the version of its rules (`games.ts`); a new file starts with one.
	'list of games',
	// What a game holds, each with a section of its own in the Game designer (`game-contents.ts`).
	'list of characters',
	'list of scripts',
	'list of info tokens',
	'list of modes and rules',
	'list of switches',
	// The rules block is a character's (`data/parts/`); the builder's Rules section is M62.
	'rules block',
	'{ afterDay, together, winner }',
	'list of { characterId, type }',
	'list of lists of character ids',
	// An alignment's win conditions, each one of a few shapes (`data/ruleset/parts/`).
	'list of objects',
	// The narrator's own pauses, set on the night's lines (`NarratorPart.svelte`).
	'list of { line, phrase, seconds }'
]);

export function fieldControl(field: GuideField): FieldControl {
	const own = CONTROLS[field.type]?.(field);
	if (own) return own;
	const { fields } = field;
	return fields?.every((f) => f.type in CONTROLS)
		? { kind: field.type.startsWith('list of') ? 'objects' : 'object', fields }
		: { kind: 'json' };
}

/**
 * Settings written as JSON that a section of the Game designer has its own controls for, by part:
 * how each team wins, how many are dealt, and the narrator's own pauses.
 */
const DRAWN_ELSEWHERE: Readonly<Record<string, readonly string[]>> = {
	alignments: ['win', 'winsAlone'],
	setup: ['counts'],
	narrator: ['pauses']
};

/**
 * The settings of one part, or one entry of a list part, that its card shows, and those only a
 * file's text can say, which are kept apart from it (Trevor, 2026-12-24: file text in the middle
 * of a game's rules was hard to understand).
 */
export function cardFields(
	part: GuideSection,
	kind: string | undefined
): { shown: GuideField[]; asText: GuideField[] } {
	const elsewhere = DRAWN_ELSEWHERE[part.part] ?? [];
	const fields = partFields(part, kind).filter(
		(f) => f !== CITE && f !== INSTRUCTIONS && !elsewhere.includes(f.name)
	);
	const isText = (f: GuideField) => fieldControl(f).kind === 'json';
	return { shown: fields.filter((f) => !isText(f)), asText: fields.filter(isText) };
}

/** Whether the guide's type wording has a control (or is knowingly JSON). */
export function knownType(type: string): boolean {
	return type in CONTROLS || JSON_TYPES.has(type);
}

/**
 * Top-level fields the builder fills in itself, or shows as parts of their own: the format,
 * revision, setup, the game's parts, its fonts, its background, what the game holds, whether
 * the Helper wrote any of it and whether it was imported.
 */
const AUTOMATIC: ReadonlySet<string> = new Set([
	'kind',
	'format',
	'revision',
	'setup',
	'game',
	'fonts',
	'background',
	'ai',
	'imported',
	...CONTENT_FIELDS
]);

/** The file's own fields (id, name, sources and the rest), as the guide lists them. */
export function topFields(): GuideField[] {
	return GUIDE_TOP.filter((f) => !AUTOMATIC.has(f.name));
}

/**
 * Every part a file can set, in two groups (Trevor, 2026-11-01: one format, auto-labelled):
 * the parts any file can set, then those that make it a game mode (`WHOLE_GAME_SECTIONS`).
 */
export function buildParts(): { any: GuideSection[]; wholeGame: GuideSection[] } {
	const whole: readonly string[] = WHOLE_GAME_SECTIONS;
	return {
		any: FILE_GUIDE_SECTIONS.filter((p) => !whole.includes(p.part)),
		wholeGame: FILE_GUIDE_SECTIONS.filter((p) => whole.includes(p.part))
	};
}

/** A part whose items are plain lines (a rule's `text`): no fields and no kinds. */
export function isLinesPart(part: GuideSection): boolean {
	return part.list && part.fields.length === 0 && part.kinds.length === 0;
}

/** The fields of one part, or one item of a list part, of the chosen kind. */
export function partFields(part: GuideSection, kind: string | undefined): GuideField[] {
	const own = part.kinds.find((k) => k.kind === kind)?.fields ?? [];
	return [...part.fields, ...own, CITE, INSTRUCTIONS];
}

/** A new, empty file: nothing but what every file needs. Its setup makes it a mode or a rule. */
export function emptyFile(): Record<string, unknown> {
	return {
		revision: GAME_MODE_REVISION,
		id: '',
		name: '',
		games: [currentGame(MAIN_GAME)],
		sources: [],
		setup: {}
	};
}

/** What a new object has to say from the start: a switch is off, and a list is empty. */
export const newFields = (fields: readonly GuideField[]): Record<string, unknown> =>
	Object.fromEntries(
		fields.flatMap((f): [string, unknown][] => {
			if (!f.required) return [];
			if (f.type === 'true or false') return [[f.name, false]];
			return f.type.startsWith('list of') ? [[f.name, []]] : [];
		})
	);

/** A part or list item changed to another kind, keeping what every kind has. */
export function withKind(part: GuideSection, value: unknown, kind: string): unknown {
	const every = new Set(partFields(part, undefined).map((f) => f.name));
	const was = typeof value === 'object' && value !== null ? Object.entries(value) : [];
	const kept = Object.fromEntries(was.filter(([key]) => every.has(key)));
	return { kind, ...newFields(partFields(part, kind)), ...kept };
}

/** A new part or list item: its first kind, or no fields at all. */
export function newPartValue(part: GuideSection): unknown {
	if (isLinesPart(part)) return '';
	return part.kinds.length
		? withKind(part, undefined, part.kinds[0].kind)
		: newFields(partFields(part, undefined));
}

export type Path = readonly (string | number)[];

/** The path as validate.ts writes it in a problem: `setup.daySteps[0].kind`. */
export function pathText(path: Path): string {
	return path.reduce<string>(
		(text, key) =>
			typeof key === 'number' ? `${text}[${key}]` : text ? `${text}.${key}` : String(key),
		''
	);
}

/** The path that `text` writes, the other way round. */
export const pathParts = (text: string): (string | number)[] =>
	[...text.matchAll(/\[(\d+)\]|[^.[\]]+/g)].map(([key, at]) =>
		at === undefined ? key : Number(at)
	);

/**
 * The value with `value` set at `path`, copying only what changes; `undefined` removes the
 * key (an optional field left empty is left out of the file).
 */
export function setAt(target: unknown, path: Path, value: unknown): unknown {
	if (path.length === 0) return value;
	const [key, ...rest] = path;
	if (typeof key === 'number') {
		const list = Array.isArray(target) ? [...target] : [];
		const next = setAt(list[key], rest, value);
		if (next === undefined && rest.length === 0) list.splice(key, 1);
		else list[key] = next;
		return list;
	}
	const object: Record<string, unknown> =
		typeof target === 'object' && target !== null && !Array.isArray(target)
			? { ...(target as Record<string, unknown>) }
			: {};
	const next = setAt(object[key], rest, value);
	if (next === undefined) delete object[key];
	else object[key] = next;
	return object;
}

/** A problem line split into where it is and what is wrong. */
export function splitIssue(issue: string): { path: string; message: string } {
	const at = issue.indexOf(': ');
	return at < 0
		? { path: '', message: issue }
		: { path: issue.slice(0, at), message: issue.slice(at + 2) };
}

/** The problems at a field, or anywhere inside it (a list's rows, an object's keys). */
export function issuesAt(issues: readonly string[], path: Path): string[] {
	const here = pathText(path);
	return issues.flatMap((issue) => {
		const { path: at, message } = splitIssue(issue);
		return at === here || at.startsWith(`${here}.`) || at.startsWith(`${here}[`)
			? [at === here ? message : `${at.slice(here.length).replace(/^\./, '')}: ${message}`]
			: [];
	});
}

/**
 * The part with one setting changed. A part the file leaves out is added first, so changing
 * any of its settings turns it on.
 */
export function setPartAt(
	part: GuideSection,
	current: unknown,
	path: Path,
	value: unknown
): unknown {
	return setAt(current === undefined ? newPartValue(part) : current, path, value);
}

/**
 * Of the places on the form (`paths`, as problems write them), the one a problem at `path` is
 * shown at: the same path, else the nearest one holding it, else the file's details.
 */
export function closestPath(path: string, paths: readonly string[]): string | undefined {
	let best: string | undefined;
	for (const p of paths) {
		const holds = path === p || path.startsWith(`${p}.`) || path.startsWith(`${p}[`);
		if (holds && (best === undefined || p.length > best.length)) best = p;
	}
	return best;
}

/** One run of a file's JSON: the lines of one part (`part`), or of what is around them. */
export interface JsonChunk {
	text: string;
	part?: string;
}

/**
 * The file as it is downloaded (two-space JSON), split so each part's lines are one chunk:
 * the builder's output makes a part's lines a link to its settings. The chunks joined are
 * the file's JSON exactly, whatever order its keys are in.
 */
export function jsonChunks(file: Record<string, unknown>): JsonChunk[] {
	const lines = JSON.stringify(file, null, 2).split('\n');
	const chunks: JsonChunk[] = [];
	let around: string[] = [];
	let part: { name: string; lines: string[] } | undefined;
	let inParts = false;
	const flushAround = () => {
		if (around.length) chunks.push({ text: around.join('\n') });
		around = [];
	};
	const flushPart = () => {
		if (part) chunks.push({ text: part.lines.join('\n'), part: part.name });
		part = undefined;
	};
	for (const line of lines) {
		if (!inParts) {
			around.push(line);
			if (line === '  "setup": {') inParts = true;
			continue;
		}
		const start = /^ {4}"((?:[^"\\]|\\.)*)": /.exec(line);
		if (start) {
			flushAround();
			flushPart();
			part = { name: JSON.parse(`"${start[1]}"`) as string, lines: [line] };
		} else if (/^ {2}\}/.test(line)) {
			flushPart();
			inParts = false;
			around.push(line);
		} else if (part) part.lines.push(line);
		else around.push(line);
	}
	flushPart();
	flushAround();
	// Each chunk after the first starts on a new line.
	return chunks.map((c, i) => (i === 0 ? c : { ...c, text: `\n${c.text}` }));
}
