/**
 * Changes to a tests file as written (`format.ts`), for the Game designer's Add buttons (M100):
 * a test, its players, its steps and its checks. Each returns a new file; the caller reads it
 * with `parseItemTests` before keeping it. A test's seats are named by their place, so a player
 * taken away moves the later ones up everywhere the test names them.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { BOARD_FORMS, type FormKit, type RawEntry } from './entry-forms.ts';

export type RawTest = Record<string, unknown>;

const isFile = (raw: unknown): Record<string, unknown> => (isObject(raw) ? raw : {});

export function rawTests(file: unknown): RawTest[] {
	const { tests } = isFile(file);
	return Array.isArray(tests) ? (tests as RawTest[]) : [];
}

/** The file with one more test at the end; `script` is what its tests play on, if it names none. */
export function withNewTest(file: unknown, test: RawTest, script?: string): unknown {
	const old = isFile(file);
	return {
		...(old.script === undefined && script !== undefined ? { script } : {}),
		...old,
		tests: [...rawTests(file), test]
	};
}

/** The file with one test changed, or taken away; none when it was the only one. */
export function withTest(file: unknown, at: number, test: RawTest | undefined): unknown {
	const tests = rawTests(file).flatMap((old, i) => (i !== at ? [old] : test ? [test] : []));
	return tests.length ? { ...isFile(file), tests } : undefined;
}

const stepsOf = (test: RawTest) => (Array.isArray(test.steps) ? (test.steps as RawEntry[]) : []);
const castOf = (test: RawTest) => (Array.isArray(test.cast) ? (test.cast as string[]) : []);

/**
 * The test with one entry changed (`at`), taken away, or added: a new step after the last one,
 * so before the checks that follow it, and a new check at the end.
 */
export function withEntry(
	test: RawTest,
	at: number | undefined,
	entry: RawEntry | undefined
): RawTest {
	const steps = [...stepsOf(test)];
	if (at !== undefined) steps.splice(at, 1, ...(entry ? [entry] : []));
	else if (entry && 'probe' in entry) steps.push(entry);
	else if (entry) steps.splice(steps.findLastIndex((e) => !('probe' in e)) + 1, 0, entry);
	return { ...test, steps };
}

export function withPlayer(test: RawTest, characterId: string, forms = BOARD_FORMS): RawTest {
	const grown = eachSeat(byPlace(test, forms), forms, (list, added) => [
		...list,
		added(list, characterId)
	]);
	return { ...grown, cast: [...castOf(test), characterId] };
}

/** The test with its lists of one thing for each seat (`FormKit.perSeat`) changed. */
function eachSeat(
	test: RawTest,
	forms: FormKit,
	change: (list: unknown[], added: NonNullable<FormKit['perSeat']>[string]) => unknown[]
): RawTest {
	const steps = stepsOf(test).map((entry) => {
		const [step] = Object.keys(entry);
		const added = step === undefined ? undefined : forms.perSeat?.[step];
		const list = added && entry[step!];
		return Array.isArray(list) ? { [step!]: change(list, added!) } : entry;
	});
	return { ...test, steps };
}

/** The test with one player's character changed. */
export function withCharacter(
	test: RawTest,
	at: number,
	characterId: string,
	forms = BOARD_FORMS
): RawTest {
	return { ...byPlace(test, forms), cast: castOf(test).with(at, characterId) };
}

/** The test without one player, or nothing while a step or check names them. */
export function withoutPlayer(test: RawTest, at: number, forms = BOARD_FORMS): RawTest | undefined {
	let named = false;
	const left = eachSeat(byPlace(test, forms), forms, (list) => list.toSpliced(at, 1));
	const next = mapSeats(left, forms, (ref) => {
		if (ref === at) named = true;
		return typeof ref === 'number' && ref > at ? ref - 1 : ref;
	});
	if (named) return undefined;
	const cast = castOf(test).toSpliced(at, 1);
	if (cast.length) return { ...next, cast };
	delete next.cast;
	return next;
}

/** The test with each seat named by its place, where it was named by the character cast there. */
export function byPlace(test: RawTest, forms = BOARD_FORMS): RawTest {
	const cast = castOf(test);
	return mapSeats(test, forms, (ref) => {
		const place = typeof ref === 'string' ? cast.indexOf(ref) : -1;
		return place < 0 ? ref : place;
	});
}

type SeatMap = (ref: number | string) => number | string;

function mapSeats(test: RawTest, forms: FormKit, map: SeatMap): RawTest {
	return { ...test, steps: stepsOf(test).map((e) => entrySeats(e, forms, map)) };
}

function entrySeats(entry: RawEntry, forms: FormKit, map: SeatMap): RawEntry {
	if ('probe' in entry) {
		const args = forms.kit.probes[String(entry.probe)]?.args ?? {};
		return Object.fromEntries(
			Object.entries(entry).map(([key, value]) => {
				if (key === 'probe') return [key, value];
				const kind = args[key]?.kind;
				if (kind === 'seat') return [key, map(value as number)];
				if (kind === 'seats') return [key, (value as number[]).map(map)];
				return [key, textSeats(value, map)];
			})
		);
	}
	const form = forms.steps[Object.keys(entry)[0]!]!;
	const values = form.read(entry) ?? {};
	for (const { key, kind } of form.fields) {
		const value = values[key];
		if (value === undefined) continue;
		if (kind === 'seat') values[key] = map(value as number);
		if (kind === 'seats' || kind === 'pointsAt') values[key] = (value as number[]).map(map);
		if (kind === 'json') values[key] = textSeats(value, map);
	}
	return form.write(values);
}

/** Each "@seat" in a free-form value or a path, by the same map. */
function textSeats(value: unknown, map: SeatMap): unknown {
	if (typeof value === 'string') {
		if (!value.includes('@')) return value;
		return value
			.split('.')
			.map((part) => {
				if (!/^@./.test(part)) return part;
				const ref = part.slice(1);
				return `@${map(/^\d+$/.test(ref) ? Number(ref) : ref)}`;
			})
			.join('.');
	}
	if (Array.isArray(value)) return value.map((v) => textSeats(v, map));
	if (!isObject(value)) return value;
	return Object.fromEntries(
		Object.entries(value).map(([key, v]) => [textSeats(key, map) as string, textSeats(v, map)])
	);
}
