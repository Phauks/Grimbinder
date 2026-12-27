/**
 * What changed in a file that several people edit at once (plan M214, Trevor, 2026-12-27), as
 * steps that each name one place in it. A step touches nothing else, so two people's steps in
 * different places both stand, whoever's arrives first. An entry of a list is named by its id
 * where every entry has one, so it is still found after someone adds, moves or removes another.
 */
import { isObject } from '#lib/core/data/validate.ts';

/** One part of a place: a field, or an entry of a list by its id or, without one, its index. */
export type Part = string | { id: string } | { at: number };
export type Place = readonly Part[];

export type Step =
	/** Sets what is at the place; `value` left out takes it away. */
	| { do: 'set'; to: Place; value?: unknown }
	/** Puts an entry in the list at the place, after the one called `after`, or first. */
	| { do: 'add'; to: Place; value: Entry; after?: string }
	/** Moves the list's entry `id` after the one called `after`, or first. */
	| { do: 'move'; to: Place; id: string; after?: string };

interface Entry {
	id: string;
	[field: string]: unknown;
}

/** Never written to: a step that names one is somebody's own doing, not the app's. */
const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']);

const isEntry = (value: unknown): value is Entry =>
	isObject(value) && typeof value.id === 'string' && value.id !== '';

/** A list whose entries can be named: each has an id of its own. */
function isNamed(list: unknown): list is Entry[] {
	return (
		Array.isArray(list) &&
		list.length > 0 &&
		list.every(isEntry) &&
		new Set(list.map((entry) => entry.id)).size === list.length
	);
}

/** Both are lists of named entries, or one is and the other is empty. */
const bothNamed = (a: unknown, b: unknown): boolean =>
	(isNamed(a) && (isNamed(b) || (Array.isArray(b) && b.length === 0))) ||
	(isNamed(b) && Array.isArray(a) && a.length === 0);

const same = (a: unknown, b: unknown): boolean =>
	a === b || JSON.stringify(a) === JSON.stringify(b);

/** The steps that make `before` into `after`. */
export function stepsBetween(before: unknown, after: unknown): Step[] {
	const steps: Step[] = [];
	compare(before, after, [], steps);
	return steps;
}

function compare(a: unknown, b: unknown, to: Place, steps: Step[]): void {
	if (a === b) return;
	if (isObject(a) && isObject(b)) {
		for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
			// JSON has no undefined, so a field set to it is one left out.
			if (b[key] === undefined) {
				if (a[key] !== undefined) steps.push({ do: 'set', to: [...to, key] });
			} else if (a[key] === undefined) {
				steps.push({ do: 'set', to: [...to, key], value: b[key] });
			} else compare(a[key], b[key], [...to, key], steps);
		}
	} else if (bothNamed(a, b)) {
		compareNamed(a as Entry[], b as Entry[], to, steps);
	} else if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
		a.forEach((entry, at) => compare(entry, b[at], [...to, { at }], steps));
	} else if (!same(a, b)) steps.push({ do: 'set', to, value: b });
}

function compareNamed(a: Entry[], b: Entry[], to: Place, steps: Step[]): void {
	const was = a.map((entry) => entry.id);
	const now = b.map((entry) => entry.id);
	const renamed = renamedAt(was, now);
	if (renamed !== undefined) {
		// Its other fields first: once it goes by its new id, the old one doesn't find it.
		const { id, ...rest } = b[renamed];
		b.forEach((entry, at) =>
			compare(
				a[at],
				at === renamed ? { ...rest, id: was[at] } : entry,
				[...to, { id: was[at] }],
				steps
			)
		);
		steps.push({ do: 'set', to: [...to, { id: was[renamed] }, 'id'], value: id });
		return;
	}
	for (const id of was) if (!now.includes(id)) steps.push({ do: 'set', to: [...to, { id }] });
	const order = was.filter((id) => now.includes(id));
	b.forEach((entry, at) => {
		const id = entry.id;
		const after = at === 0 ? {} : { after: now[at - 1] };
		if (!was.includes(id)) {
			steps.push({ do: 'add', to, value: entry, ...after });
			order.splice(at, 0, id);
			return;
		}
		if (order[at] !== id) {
			steps.push({ do: 'move', to, id, ...after });
			order.splice(order.indexOf(id), 1);
			order.splice(at, 0, id);
		}
		compare(a[was.indexOf(id)], entry, [...to, { id }], steps);
	});
}

/** The index of the one entry that got another id where it stands, when that is all that moved. */
function renamedAt(was: string[], now: string[]): number | undefined {
	if (was.length !== now.length) return undefined;
	const changed = was.flatMap((id, at) => (id === now[at] ? [] : [at]));
	return changed.length === 1 && !was.includes(now[changed[0]]) ? changed[0] : undefined;
}

/** `file` with `steps` done; one that names something gone since does nothing. */
export const withSteps = (file: unknown, steps: readonly Step[]): unknown =>
	steps.reduce((done, step) => apply(done, step, 0), file);

function apply(value: unknown, step: Step, depth: number): unknown {
	if (depth === step.to.length) return arrive(value, step);
	const part = step.to[depth];
	const takesAway = step.do === 'set' && step.value === undefined && depth === step.to.length - 1;
	if (typeof part === 'string') {
		// A field set inside one that isn't there makes it.
		if (value === undefined && takesAway) return value;
		const held = value === undefined ? {} : value;
		if (!isObject(held) || UNSAFE.has(part)) return value;
		if (takesAway) {
			return Object.fromEntries(Object.entries(held).filter(([key]) => key !== part));
		}
		const next = apply(held[part], step, depth + 1);
		return next === held[part] ? value : { ...held, [part]: next };
	}
	const at = indexIn(value, part);
	if (at === undefined) return value;
	const list = value as unknown[];
	if (takesAway) return list.filter((_, other) => other !== at);
	const next = apply(list[at], step, depth + 1);
	return next === list[at] ? value : list.with(at, next);
}

function arrive(value: unknown, step: Step): unknown {
	if (step.do === 'set') return step.value;
	const list: Entry[] = Array.isArray(value) ? value : [];
	const id = step.do === 'add' ? step.value.id : step.id;
	const entry = step.do === 'add' ? step.value : list.find((other) => other?.id === id);
	if (!entry) return value;
	const rest = list.filter((other) => other?.id !== id);
	const before = rest.findIndex((other) => other?.id === step.after);
	// After one that is gone: last.
	const at = step.after === undefined ? 0 : before === -1 ? rest.length : before + 1;
	return rest.toSpliced(at, 0, entry);
}

/** Where `part` is in `value`, a list that has it. */
function indexIn(value: unknown, part: Exclude<Part, string>): number | undefined {
	if (!Array.isArray(value)) return undefined;
	const at = 'id' in part ? value.findIndex((entry) => entry?.id === part.id) : part.at;
	return at >= 0 && at < value.length ? at : undefined;
}

/** Steps as another device sent them; undefined when they aren't any. */
export function readSteps(raw: unknown): Step[] | undefined {
	if (!Array.isArray(raw)) return undefined;
	const steps = raw.map(readStep);
	return steps.every((step) => step !== undefined) ? steps : undefined;
}

function readStep(raw: unknown): Step | undefined {
	if (!isObject(raw)) return undefined;
	const to = readPlace(raw.to);
	const after = raw.after === undefined ? {} : { after: raw.after as string };
	if (!to || (raw.after !== undefined && typeof raw.after !== 'string')) return undefined;
	switch (raw.do) {
		case 'set':
			// The file itself is never swapped or taken away, only what is in it.
			if (!to.length) return undefined;
			return { do: 'set', to, ...(raw.value === undefined ? {} : { value: raw.value }) };
		case 'add':
			return isEntry(raw.value) ? { do: 'add', to, value: raw.value, ...after } : undefined;
		case 'move':
			return typeof raw.id === 'string' ? { do: 'move', to, id: raw.id, ...after } : undefined;
		default:
			return undefined;
	}
}

/** A place deeper than any file goes is no place. */
const MAX_DEPTH = 40;

/** A place as another device sent it. */
export function readPlace(raw: unknown): Place | undefined {
	if (!Array.isArray(raw) || raw.length > MAX_DEPTH) return undefined;
	const parts = raw.map((part): Part | undefined => {
		if (typeof part === 'string') return UNSAFE.has(part) ? undefined : part;
		if (!isObject(part)) return undefined;
		if (typeof part.id === 'string') return { id: part.id };
		return Number.isSafeInteger(part.at) && (part.at as number) >= 0
			? { at: part.at as number }
			: undefined;
	});
	return parts.every((part) => part !== undefined) ? parts : undefined;
}

/** The place `path` leads to in `file`: a list's index as the id of the entry there. */
export function placeOf(file: unknown, path: readonly (string | number)[]): Place {
	let value = file;
	return path.map((key) => {
		const held = value;
		value = Array.isArray(held) ? held[Number(key)] : isObject(held) ? held[key] : undefined;
		if (typeof key === 'string') return key;
		return isNamed(held) && held[key] ? { id: held[key].id } : { at: key };
	});
}

/** The path to `place` in `file` as it is now; undefined when what it names is gone. */
export function pathOf(file: unknown, place: Place): (string | number)[] | undefined {
	let value = file;
	const path: (string | number)[] = [];
	for (const part of place) {
		const key = typeof part === 'string' ? part : indexIn(value, part);
		if (key === undefined) return undefined;
		path.push(key);
		value = Array.isArray(value) ? value[Number(key)] : isObject(value) ? value[key] : undefined;
	}
	return path;
}
