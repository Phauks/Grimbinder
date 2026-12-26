import { stoppedIn } from '../words/stopped-words.ts';

/** A button a table's script puts out, as every device at the table draws it. */
export interface ScriptButton {
	id: string;
	/** `label` is only words; `input` is a box to write in. */
	kind: 'button' | 'input' | 'label';
	/** The piece it is on, which it moves with. */
	on?: string;
	/** Its middle in the table's units: from its piece's middle, or on the table by itself. */
	x: number;
	y: number;
	width: number;
	height: number;
	/** Degrees clockwise. */
	turn: number;
	label: string;
	/** How tall its letters are, in the table's units. */
	size: number;
	colour?: string;
	/** Nothing shows behind the label. */
	clear?: true;
	ink?: string;
	tip?: string;
	/** What is written in an `input`. */
	value?: string;
}

export const MAX_BUTTONS = 500;
/** The most letters on one, or written in one. */
export const MAX_BUTTON_WORDS = 120;
/** The most a script says at once. */
export const MAX_SAID = 300;

/** What changed among them, as a clock's own label does each second; `all` starts afresh. */
export interface ButtonChange {
	set: ScriptButton[];
	gone: string[];
	all?: true;
}

/** What makes `now` out of `was`, or none when they are the same; with no `was`, all of it. */
export function buttonChange(
	was: readonly ScriptButton[] | undefined,
	now: readonly ScriptButton[]
): ButtonChange | undefined {
	if (!was) return { set: [...now], gone: [], all: true };
	const before = new Map(was.map((button) => [button.id, JSON.stringify(button)]));
	const set = now.filter((button) => before.get(button.id) !== JSON.stringify(button));
	for (const { id } of now) before.delete(id);
	const gone = [...before.keys()];
	return set.length || gone.length ? { set, gone } : undefined;
}

export function changedButtons(
	was: readonly ScriptButton[],
	{ set, gone, all }: ButtonChange
): ScriptButton[] {
	const next = new Map(all ? [] : was.map((button) => [button.id, button]));
	for (const id of gone) next.delete(id);
	for (const button of set) next.set(button.id, button);
	return [...next.values()].slice(0, MAX_BUTTONS);
}

const number = (value: unknown, most: number): number | undefined =>
	typeof value === 'number' && Math.abs(value) <= most ? value : undefined;
const readScriptColour = (value: unknown): string | undefined =>
	typeof value === 'string' && /^#[0-9a-f]{6}$/.test(value) ? value : undefined;

/** What a script says or writes on a button, unless they are words the app takes from nobody. */
export function readScriptWords(raw: unknown, most: number): string {
	const words = typeof raw === 'string' ? raw.slice(0, most).trim() : '';
	return words && !stoppedIn(words) ? words : '';
}

/** The buttons in this JSON; one that isn't a button is left out. */
export function readScriptButtons(raw: unknown): ScriptButton[] {
	if (!Array.isArray(raw)) return [];
	return raw.slice(0, MAX_BUTTONS).flatMap((one): ScriptButton[] => {
		if (typeof one !== 'object' || one === null) return [];
		const given = one as Record<string, unknown>;
		const kind = (['button', 'input', 'label'] as const).find((name) => name === given.kind);
		const [x, y] = [number(given.x, 1000), number(given.y, 1000)];
		const [width, height] = [number(given.width, 1000), number(given.height, 1000)];
		const [size, turn] = [number(given.size, 100), number(given.turn, 360)];
		const id = typeof given.id === 'string' && /^[\w-]{1,40}:\w{1,10}:\d{1,4}$/.test(given.id);
		if (!kind || !id || x === undefined || y === undefined || turn === undefined) return [];
		if (width === undefined || height === undefined || !size) return [];
		const [colour, ink] = [readScriptColour(given.colour), readScriptColour(given.ink)];
		const tip = readScriptWords(given.tip, MAX_BUTTON_WORDS);
		return [
			{
				...{ id: given.id as string, kind, x, y, width, height, turn, size },
				label: readScriptWords(given.label, MAX_BUTTON_WORDS),
				...(typeof given.on === 'string' && /^[\w-]{1,40}$/.test(given.on) ? { on: given.on } : {}),
				...(colour ? { colour } : {}),
				...(given.clear === true ? { clear: true } : {}),
				...(ink ? { ink } : {}),
				...(tip ? { tip } : {}),
				...(kind === 'input' ? { value: readScriptWords(given.value, MAX_BUTTON_WORDS) } : {})
			}
		];
	});
}

export function readButtonChange(raw: {
	set: unknown;
	gone: unknown;
	all?: unknown;
}): ButtonChange {
	const gone = Array.isArray(raw.gone) ? raw.gone.slice(0, MAX_BUTTONS) : [];
	return {
		set: readScriptButtons(raw.set),
		gone: gone.filter((id) => typeof id === 'string'),
		...(raw.all === true ? { all: true } : {})
	};
}
