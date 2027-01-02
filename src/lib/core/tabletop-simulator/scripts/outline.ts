/**
 * What a script holds, read without running it (plan M264): its functions, what each does step by
 * step, and which buttons and events start them. Told from the words alone, so a step is there
 * whether or not an "if" round it lets it happen.
 */
import { tokens } from './dialect.ts';
import { doesNothing } from './missing-commands.ts';

/** What a command does, for the ones a game is built from; any other goes unmentioned. */
const STEPS = [
	['deal', /^deal/],
	['shuffle', /^(?:shuffle|randomize)$/],
	['take', /^takeObject$/],
	['put', /^putObject$/],
	['move', /^(?:setPosition|setPositionSmooth|translate|positionToWorld)$/],
	['turn', /^(?:flip|setRotation|setRotationSmooth|rotate)$/],
	['lock', /^setLock$/],
	['roll', /^roll$/],
	['add', /^(?:spawnObject|spawnObjectJSON|spawnObjectData|clone)$/],
	['remove', /^(?:destroyObject|destruct)$/],
	['join', /^group$/],
	['say', /^(?:broadcast|broadcastTo\w+|printTo\w+)$/],
	['look', /^(?:getObjects|getQuantity|getHandObjects|Physics\.cast)$/],
	['count', /^(?:setValue|increment|decrement)$/],
	['buttons', /^(?:createButton|editButton|createInput|editInput|removeButton|clearButtons)$/],
	['wait', /^(?:Wait\.(?:time|frames|condition)|Timer\.[cC]reate)$/],
	['web', /^WebRequest\./]
] as const;
export type StepKind = (typeof STEPS)[number][0];

export interface ScriptStep {
	line: number;
	/** How many times it is there one after the other. */
	times: number;
	/** The command as it is written, such as `setLock`; or the script's own function it calls. */
	command?: string;
	part?: string;
	/** Nothing for a command that only is there because it does nothing here. */
	kind?: StepKind;
	/** It has no counterpart on our table. */
	nothing?: boolean;
}
/** One of a script's own functions, `line` to `end`. */
export interface ScriptPart {
	name: string;
	line: number;
	end: number;
	steps: ScriptStep[];
	/** Everything it does, by way of the others it calls too, in the order first met. */
	kinds: StepKind[];
	/** The functions it goes through, its own first. */
	through: string[];
}
export interface ScriptOutline {
	lines: number;
	parts: ScriptPart[];
	/** The functions its buttons name, which may be another script's. */
	buttons: { label: string; calls: string; line: number }[];
	/** The functions the game calls by itself, such as `onLoad`. */
	events: ScriptPart[];
	/** The lines with a command that does nothing here. */
	idle: number[];
}

const GROUPS = new Set([
	...['Wait', 'Timer', 'WebRequest', 'Physics', 'UI', 'Turns', 'Notes', 'Lighting', 'Grid'],
	...['Backgrounds', 'Tables', 'MusicPlayer', 'Time', 'Info', 'Hands']
]);
/** What the game calls by itself, as the maker's guide names them, with their older spellings. */
const EVENT =
	/^(?:on(?:[lL]oad|[sS]ave|[dD]estroy|(?:Fixed)?Update|Chat|ExternalMessage|Blindfold|Drop(?:ped)?|Pick(?:ed)?Up|Flick|Hover|Randomize|Rotate|NumberTyped|Peek|StateChange|PageChange|(?:Scripting|Search|Collision|Group|ZoneGroup|Object|Player)\w+)|(?:filter|try)Object\w+)$/;
const isName = (text = '') => /^[A-Za-z_]/.test(text);
const isString = (text = '') => /^["']/.test(text);
const unquoted = (text: string) =>
	text
		.replace(/^["']|["']$/g, '')
		.replace(/\\n/g, ' ')
		.replace(/\\(.)/g, '$1')
		.trim();
/** How far from the function it names a button's words may stand, where no braces hold both. */
const NEAR = 60;

interface Word {
	text: string;
	line: number;
}

/** The words that set `name` in the same `{ }` as the word at `at`, or nearest to it. */
function fieldBeside(words: readonly Word[], at: number, name: string): string {
	const value = (i: number) =>
		words[i]?.text === name && words[i + 1]?.text === '=' && isString(words[i + 2]?.text)
			? unquoted(words[i + 2].text)
			: undefined;
	let from = at;
	for (let depth = 0; from > 0; from--) {
		if (words[from].text === '}') depth++;
		if (words[from].text === '{' && depth-- === 0) break;
	}
	if (from > 0 && at - from < NEAR * 4)
		for (let i = from + 1, depth = 0; i < words.length && depth >= 0; i++) {
			if (words[i].text === '{') depth++;
			if (words[i].text === '}') depth--;
			const found = depth === 0 ? value(i) : undefined;
			if (found !== undefined) return found;
		}
	for (let away = 1; away < NEAR; away++) {
		const found = value(at - away) ?? value(at + away);
		if (found !== undefined) return found;
	}
	return '';
}

/** Where a function starts: the name it is given there, as a call writes it; none has none. */
function nameAt(words: readonly Word[], at: number): string | undefined {
	const text = (i: number) => words[i]?.text ?? '';
	const dotted = (i: number) => text(i) === '.' || text(i) === ':';
	if (isName(text(at + 1)))
		return dotted(at + 2) ? `${text(at + 1)}.${text(at + 3)}` : text(at + 1);
	if (text(at - 1) !== '=' || !isName(text(at - 2))) return undefined;
	if (dotted(at - 3)) return `${text(at - 4)}.${text(at - 2)}`;
	// A field of a table, `{ click = function() end }`, is no name to call it by.
	return ['{', ',', ';'].includes(text(at - 3)) ? undefined : text(at - 2);
}

export function outline(code: string): ScriptOutline {
	const words: Word[] = [];
	let line = 1;
	for (const { text, kind } of tokens(code)) {
		if (kind !== 'space' && !text.startsWith('--')) words.push({ text, line });
		line += text.split('\n').length - 1;
	}

	const parts = new Map<string, ScriptPart>();
	const names = new Set(
		words.flatMap(({ text }, i) => (text === 'function' ? (nameAt(words, i) ?? []) : []))
	);
	const buttons: ScriptOutline['buttons'] = [];
	const idle = new Set<number>();
	/** Every block that is open, each with its function where it is a named one. */
	const open: (ScriptPart | undefined)[] = [];
	const add = (step: Omit<ScriptStep, 'times'>) => {
		const steps = open.findLast((part) => part)?.steps;
		const last = steps?.at(-1);
		const same =
			last &&
			last.part === step.part &&
			last.kind === step.kind &&
			last.nothing === step.nothing &&
			(step.kind || last.command === step.command);
		if (same) last.times++;
		else steps?.push({ ...step, times: 1 });
	};

	words.forEach(({ text, line }, i) => {
		const before = words[i - 1]?.text;
		const next = words[i + 1]?.text;
		if (text === 'function') {
			const name = nameAt(words, i);
			const part = name ? { name, line, end: line, steps: [], kinds: [], through: [] } : undefined;
			// As in Lua, the last one written under a name is the one that counts.
			if (part) parts.set(part.name, part);
			return void open.push(part);
		}
		if (text === 'if' || text === 'do' || text === 'repeat') return void open.push(undefined);
		if (text === 'end' || text === 'until') {
			const closed = open.pop();
			if (closed) closed.end = line;
			return;
		}
		if (isString(text)) {
			const said = unquoted(text);
			if (before === '=' && words[i - 2]?.text === 'click_function')
				buttons.push({ label: fieldBeside(words, i - 2, 'label'), calls: said, line });
			// Timers, coroutines and calls between scripts name a function in a string.
			else if (names.has(said)) add({ part: said, line });
			return;
		}
		// `takeObject(...)`, and `takeObject{...}`, which is the same.
		if (!isName(text) || (next !== '(' && next !== '{') || before === 'function') return;
		const on = before === '.' || before === ':' ? (words[i - 2]?.text ?? '') : undefined;
		const own = on === undefined ? text : `${on}.${text}`;
		if (names.has(own)) {
			if (words[i - 3]?.text !== 'function') add({ part: own, line });
			return;
		}
		const grouped = on !== undefined && GROUPS.has(on) && words[i - 3]?.text !== '.';
		const command = grouped ? own : text;
		const nothing = doesNothing(command, grouped ? 'group' : on === undefined ? 'none' : 'thing');
		if (nothing) idle.add(line);
		const kind = STEPS.find(([, is]) => is.test(command))?.[0];
		if (kind || nothing) add({ command, line, kind, ...(nothing ? { nothing } : {}) });
	});

	for (const part of parts.values()) {
		const kinds = new Set<StepKind>();
		const through = new Set<string>();
		const visit = ({ name, steps }: ScriptPart) => {
			through.add(name);
			for (const { part: other, kind } of steps) {
				if (kind) kinds.add(kind);
				if (other && !through.has(other)) visit(parts.get(other)!);
			}
		};
		visit(part);
		part.kinds = [...kinds];
		part.through = [...through];
	}
	// A call to one that does nothing worth a line is not worth one either.
	const says = ({ steps }: ScriptPart): boolean => steps.some(({ part }) => !part);
	const worth = new Set(
		[...parts.values()]
			.filter(({ through }) => through.some((name) => says(parts.get(name)!)))
			.map(({ name }) => name)
	);
	for (const part of parts.values())
		part.steps = part.steps.filter((step) => !step.part || worth.has(step.part));
	return {
		lines: line,
		parts: [...parts.values()],
		buttons,
		events: [...parts.values()].filter(({ name }) => EVENT.test(name)),
		idle: [...idle]
	};
}
