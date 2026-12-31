/**
 * The standard parts of an ability, for the Character builder (Trevor, 2026-10-18: "creating
 * ability has certain standard parts, rather than being full custom (although still allow
 * that)").
 *
 * An ability is one piece of text. This reads it as:
 * - its opening: when it acts ("Every night", "Once, during the day"), from `SORT_ORDER_PHRASES`;
 * - the rest of the sentence, the user's own;
 * - its setup changes: the [bracketed] clauses ("+2 Outcasts", "-1 or +1 Outcast", "No Beast",
 *   "+the Cattle Baron"), so `modifierFromText` reads them back for setup and the bag.
 * Changing a part rewrites only that part of the text; anything typed by hand stays.
 *
 * It writes as the main game does, "Every night: Select 1 player. They are poisoned.", and also
 * reads and keeps the other common way, "Each night, choose a player: they are poisoned.",
 * which scripts from elsewhere use (`Wording`).
 */
import { SORT_ORDER_PHRASES } from '#lib/core/data/sort-order.ts';
import type { Chooses } from '#lib/core/data/parts/chooses.ts';
import type { CharacterId, CharacterName } from '#lib/core/data/types.ts';
import type { SeatedType } from '#lib/core/data/types.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { typeWord } from '#lib/core/data/ruleset/ports.ts';
import { TYPE_WORDS } from '#lib/core/rules/setup/setup-modifiers.ts';

/** One clause of the setup bracket. */
export type SetupPart =
	/** "+2 Outcasts", "-1 or +1 Outcast", "+0 to +2 Citizens". `to` is the second number. */
	| { kind: 'count'; type: SeatedType; from: number; to?: number; join?: 'or' | 'to' }
	/** "-? to +? Outcasts": the Storyteller picks how many. */
	| { kind: 'any'; type: SeatedType }
	/** "No Beast". */
	| { kind: 'none'; type: SeatedType }
	/** "+0 to +2 Tumbleweeds": more copies of this same character. */
	| { kind: 'copies'; from: number; to: number }
	/** "+the Cattle Baron": another character that must be in play. */
	| { kind: 'character'; id: CharacterId; name: CharacterName }
	/** Any other clause, kept as typed ("1 Citizen is evil"). */
	| { kind: 'text'; text: string };

export type SetupPartKind = SetupPart['kind'];

/** Each type's name, for one and for several, as the main game says them. */
const nameOf = (type: SeatedType, many: boolean): string =>
	typeWord(MAIN_GAME, type)[many ? 'many' : 'one'];

/** Some scripts have curly quotes and true minus signs; compare them as plain ones. */
const plain = (text: string) => text.replace(/[“”]/g, '"').replace(/[−–]/g, '-');

/** "+2", "-1"; a zero takes the sign of the number it is paired with ("-0 or -1"). */
function signed(n: number, pair?: number): string {
	if (n < 0) return `-${-n}`;
	if (n === 0 && pair !== undefined && pair < 0) return '-0';
	return `+${n}`;
}

function plural(name: string): string {
	return /[^aeiou]y$/i.test(name) ? `${name.slice(0, -1)}ies` : `${name}s`;
}

/** One clause as an ability writes it. `self` is this character's name, for copies. */
export function setupPartText(part: SetupPart, self: string): string {
	switch (part.kind) {
		case 'count': {
			const values = part.to === undefined ? [part.from] : [part.from, part.to];
			const many = values.some((v) => Math.abs(v) > 1);
			const word = nameOf(part.type, many);
			if (part.to === undefined) return `${signed(part.from)} ${word}`;
			return `${signed(part.from, part.to)} ${part.join ?? 'or'} ${signed(part.to, part.from)} ${word}`;
		}
		case 'any':
			return `-? to +? ${nameOf(part.type, true)}`;
		case 'none':
			return `No ${nameOf(part.type, false)}`;
		case 'copies': {
			const name = self.trim() || '?';
			const word = part.to > 1 ? plural(name) : name;
			return part.from === part.to
				? `+${part.from} ${word}`
				: `+${part.from} to +${part.to} ${word}`;
		}
		case 'character':
			return `+the ${part.name}`;
		case 'text':
			return part.text.trim();
	}
}

const signedNumber = (raw: string) => Number(raw.replace(/\s/g, ''));

/** Reads one bracket clause back into a part; anything else stays as text. */
function readSetupPart(
	clause: string,
	self: string,
	findByName?: (name: string) => { id: CharacterId; name: CharacterName } | undefined
): SetupPart {
	const text = plain(clause).trim();
	let m: RegExpExecArray | null;
	if ((m = /^([+-]\s*\d+)\s+(or|to)\s+([+-]\s*\d+)\s+(\w+)$/i.exec(text))) {
		const type = TYPE_WORDS[m[4].toLowerCase()];
		if (type) {
			const join = m[2].toLowerCase() as 'or' | 'to';
			return { kind: 'count', type, from: signedNumber(m[1]), to: signedNumber(m[3]), join };
		}
	}
	if ((m = /^([+-]\s*\d+)\s+(\w+)$/i.exec(text))) {
		const type = TYPE_WORDS[m[2].toLowerCase()];
		if (type) return { kind: 'count', type, from: signedNumber(m[1]) };
	}
	if ((m = /^-\s*\?\s*to\s*\+\s*\?\s+(\w+)$/i.exec(text))) {
		const type = TYPE_WORDS[m[1].toLowerCase()];
		if (type) return { kind: 'any', type };
	}
	if ((m = /^no\s+(\w+)$/i.exec(text))) {
		const type = TYPE_WORDS[m[1].toLowerCase()];
		if (type) return { kind: 'none', type };
	}
	if ((m = /^\+\s*(\d+)(?:\s+to\s+\+\s*(\d+))?\s+(.+)$/i.exec(text)) && isSelf(self, m[3])) {
		const from = Number(m[1]);
		return { kind: 'copies', from, to: m[2] === undefined ? from : Number(m[2]) };
	}
	if ((m = /^\+\s*the\s+(.+)$/i.exec(text))) {
		const found = findByName?.(m[1]);
		if (found) return { kind: 'character', id: found.id, name: found.name };
	}
	return { kind: 'text', text: clause.trim() };
}

function isSelf(self: string, text: string): boolean {
	const own = self.trim().toLowerCase();
	const t = text.trim().toLowerCase();
	return !!own && (t === own || t === plural(own));
}

/** The openings the Character builder offers, as the main game writes them. */
export const OPENINGS: readonly string[] = [
	'Night 1',
	'Every night',
	'Nights 2+',
	'Every day',
	'Once, at night',
	'Once, nights 2+',
	'Once, during the day',
	'Once',
	'Your first day',
	'When you die',
	'If you die at night',
	'When you are executed',
	'Always'
];

/**
 * How an ability is worded: `short`, "Every night: Select 1 player. They die.", as the main game
 * writes; or `long`, "Each night, choose a player: they die.".
 */
type Wording = 'short' | 'long';

const BRACKET = /\s*\[([^\]]*)\]\s*$/;

export interface AbilityParts {
	/** The phrase it opens with, one of `SORT_ORDER_PHRASES`; '' when it opens with none of them. */
	opening: string;
	/** Everything after the opening, before the setup bracket. */
	rest: string;
	setup: SetupPart[];
}

/** The longest of `SORT_ORDER_PHRASES` the text starts with, ending at a word boundary. */
export function openingPhrase(text: string): string {
	const t = plain(text);
	let best = '';
	for (const phrase of SORT_ORDER_PHRASES) {
		if (!t.startsWith(phrase) || /[A-Za-z0-9]/.test(t.charAt(phrase.length))) continue;
		if (phrase.length > best.length) best = phrase;
	}
	return best;
}

/** Splits an ability into its parts. The trailing [bracket] is the setup. */
export function readAbility(
	ability: string,
	self: string,
	findByName?: (name: string) => { id: CharacterId; name: CharacterName } | undefined
): AbilityParts {
	const match = BRACKET.exec(ability);
	const body = match ? ability.slice(0, match.index) : ability;
	const setup = match
		? match[1]
				.split(/\.\s+|\.$|;\s*/)
				.map((c) => c.trim())
				.filter(Boolean)
				.map((c) => readSetupPart(c, self, findByName))
		: [];
	const opening = openingPhrase(body);
	return { opening, rest: body.slice(opening.length), setup };
}

/** Puts the parts back together as one ability. */
export function writeAbility(parts: AbilityParts, self: string): string {
	const rest = parts.opening && /^[A-Za-z0-9]/.test(parts.rest) ? ` ${parts.rest}` : parts.rest;
	const body = `${parts.opening}${rest}`.trimEnd();
	const clauses = parts.setup.map((p) => setupPartText(p, self)).filter(Boolean);
	if (clauses.length === 0) return body;
	return `${body}${body ? ' ' : ''}[${clauses.join('. ')}]`;
}

/**
 * The ability with a new opening phrase ('' removes it), the rest kept. With one of `OPENINGS`
 * its choice and result are worded to match.
 */
export function withOpening(ability: string, opening: string, self: string): string {
	const parts = readAbility(ability, self);
	const { wording, ...action } = readAction(parts.rest, !!parts.opening);
	const next = opening && !OPENINGS.includes(opening) ? wording : 'short';
	if (next !== wording) {
		const choice = readChoice(action.choice);
		if (choice) action.choice = choiceText(choice, next);
		if (action.result) action.result = inWording(action.result, next);
	}
	return writeAbility(
		{ ...parts, opening, rest: writeAction({ ...action, wording: next }, !!opening) },
		self
	);
}

/** The ability with new setup parts, the text kept. */
export function withSetup(ability: string, setup: SetupPart[], self: string): string {
	return writeAbility({ ...readAbility(ability, self), setup }, self);
}

/** Who an ability chooses: players, only those alive or dead, or characters. */
export type ChoiceWho = Chooses['who'] | 'characters';

/**
 * Who an ability chooses and how many (Trevor, 2026-12-23: "should allow for more than pick one
 * or two, could be any number, or fractional (half rounded up)"). A share is of `who`. Only
 * players come in shares.
 */
export interface Choice {
	who: ChoiceWho;
	count: Chooses['count'];
	/** Which way a share that isn't whole goes. */
	rounded: 'up' | 'down';
	/** "(not yourself)". */
	notSelf: boolean;
}

/** The most players the Character builder offers by number; a typed ability may say more. */
export const MOST_CHOSEN = 20;

const SHARE_WORDS: Readonly<Record<Exclude<Chooses['count'], number>, string>> = {
	half: 'half the',
	third: 'a third of the',
	quarter: 'a quarter of the',
	any: 'any number of'
};

const SHARES = Object.keys(SHARE_WORDS) as (keyof typeof SHARE_WORDS)[];

/** "select 1 player", "pick 2 other living players", "choose half the alive players (rounded up)". */
const CHOICE = new RegExp(
	`^(?:select|pick|choose) (an?|[1-9]\\d?|${SHARES.map((share) => SHARE_WORDS[share]).join('|')}) ` +
		'(other )?(?:(alive|living|dead) )?(player|character)s?' +
		'(?: \\((?:rounded (up|down)(, not yourself)?|(not yourself))\\))?(?![A-Za-z0-9])',
	'i'
);

/** Reads "select 2 living players" at the start of `text`; undefined when it says no such thing. */
export function readChoice(text: string): (Choice & { text: string }) | undefined {
	const m = CHOICE.exec(text);
	if (!m) return undefined;
	const [said, many, other, state, noun, rounded, notSelfToo, notSelf] = m.map((g) =>
		g?.toLowerCase()
	);
	const share = SHARES.find((s) => SHARE_WORDS[s] === many);
	const characters = noun === 'character';
	// "An alive character", "half the characters": not a choice the builder can write.
	if (characters && (other || state || (share && share !== 'any'))) return undefined;
	return {
		text: text.slice(0, said.length),
		// "A living player" means "an alive player" (Trevor, 2026-12-23: "are the same").
		who: characters ? 'characters' : state === 'dead' ? 'dead' : state ? 'alive' : 'players',
		count: share ?? (/^\d/.test(many) ? Number(many) : 1),
		rounded: rounded === 'down' ? 'down' : 'up',
		notSelf: !!(other || notSelfToo || notSelf)
	};
}

/** Whether the choice is a share of the players, which may need rounding. */
export const isShare = (count: Chooses['count']): boolean =>
	typeof count === 'string' && count !== 'any';

/** The choice as an ability says it: "Select 2 other living players", "choose a player". */
export function choiceText(
	{ who, count, rounded, notSelf }: Choice,
	wording: Wording = 'short'
): string {
	const short = wording === 'short';
	const noun = who === 'characters' ? 'character' : 'player';
	const state = { players: '', alive: short ? 'living ' : 'alive ', dead: 'dead ', characters: '' }[
		who
	];
	const what = `${short && notSelf ? 'other ' : ''}${state}${noun}`;
	const one = short ? '1' : who === 'alive' ? 'an' : 'a';
	const many =
		count === 1
			? `${one} ${what}`
			: `${typeof count === 'number' ? count : SHARE_WORDS[count]} ${what}s`;
	const notes = [
		...(isShare(count) ? [`rounded ${rounded}`] : []),
		...(notSelf && !short ? ['not yourself'] : [])
	];
	return `${short ? 'Select' : 'choose'} ${many}${notes.length ? ` (${notes.join(', ')})` : ''}`;
}

/**
 * What a character's rules say of the choice (`chooses`): undefined for characters, who have no
 * reminders to place, and for one player of any kind, which every step does already.
 */
export function choiceRule({ who, count, rounded, notSelf }: Choice): Chooses | undefined {
	if (who === 'characters' || (who === 'players' && count === 1 && !notSelf)) return undefined;
	return {
		who,
		count,
		...(isShare(count) && rounded === 'down' ? { rounded } : {}),
		...(notSelf ? { notSelf } : {})
	};
}

/** What an ability most often does after its choice, by wording. */
const RESULTS: Readonly<Record<Wording, readonly string[]>> = {
	short: ['Learn', 'They are poisoned', 'They are drunk'],
	long: ['you learn', 'they are poisoned', 'they are drunk']
};

/** What the Character builder offers an ability to do after its choice. */
export const RESULT_PHRASES = RESULTS.short;

/** `phrase`, one of `RESULTS`, in `wording`'s words. */
function inWording(phrase: string, wording: Wording): string {
	const same = (p: string) => p.toLowerCase() === phrase.toLowerCase();
	const at = Math.max(RESULTS.short.findIndex(same), RESULTS.long.findIndex(same));
	return RESULTS[wording][at] ?? phrase;
}

/** The one of `RESULT_PHRASES` that `result` says, or ''. */
export const resultPhrase = (result: string): string => inWording(result, 'short');

/** The part of an ability after its opening: who is chosen, what happens, and the rest. */
export interface AbilityAction {
	/** The choice as written (`readChoice` reads it), or ''. */
	choice: string;
	/** One of the results (`resultPhrase`), as written, or ''. */
	result: string;
	/** Everything after them, as typed. */
	tail: string;
	wording: Wording;
}

/** The longest phrase `text` starts with (any case), ending at a word boundary. */
function longestPhrase(text: string, phrases: readonly string[]): string {
	let best = '';
	for (const phrase of phrases) {
		if (text.slice(0, phrase.length).toLowerCase() !== phrase.toLowerCase()) continue;
		if (/[A-Za-z0-9]/.test(text.charAt(phrase.length))) continue;
		if (phrase.length > best.length) best = phrase;
	}
	return best;
}

/**
 * Reads the text after the opening (`: Select 1 player. They are poisoned.`). After an opening
 * the action follows its colon or comma; with no opening it starts the ability.
 */
export function readAction(rest: string, hasOpening: boolean): AbilityAction {
	const lead = hasOpening ? /^[,:]\s*/.exec(rest) : /^/.exec(rest);
	const start = lead ? rest.slice(lead[0].length) : '';
	const wording: Wording = (hasOpening ? /^,/.test(rest) : /^(choose|you|they)\b/.test(start))
		? 'long'
		: 'short';
	const unread: AbilityAction = { choice: '', result: '', tail: rest, wording };
	if (!lead) return unread;
	let s = start;
	const choice = readChoice(s)?.text ?? '';
	if (choice) {
		s = s.slice(choice.length);
		const gap = /^:\s*/.exec(s) ?? /^\.\s+/.exec(s);
		const after = gap ? s.slice(gap[0].length) : s;
		if (!gap && /^[A-Za-z0-9]/.test(s.trimStart())) return unread;
		// Another sentence stays as typed, its full stop with it, unless it opens with a result.
		if (gap && (gap[0].startsWith(':') || longestPhrase(after, RESULTS[wording]))) s = after;
	}
	const result = longestPhrase(s, RESULTS[wording]);
	if (result) s = s.slice(result.length);
	if (!choice && !result) return unread;
	return { choice, result, tail: s, wording };
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Puts the action back together, as `readAction` reads it. */
export function writeAction(action: AbilityAction, hasOpening: boolean): string {
	const { choice, result, tail, wording } = action;
	const gap = wording === 'short' ? '. ' : ': ';
	const words = (text: string) => (wording === 'short' ? capital(text) : text);
	let text = `${result}${tail}`;
	// After a choice, words go after its full stop or colon; "(different to last night)" or "."
	// follow it directly.
	if (choice) text = `${choice}${/^[A-Za-z0-9]/.test(text) ? `${gap}${words(text)}` : text}`;
	// What is left when both parts are removed keeps its place after the opening.
	text = text.replace(/^([.,:]\s+)(?=[A-Za-z0-9])/, '');
	if (!/^[A-Za-z0-9]/.test(text)) return text;
	if (!hasOpening) return capital(text);
	return wording === 'short' ? `: ${capital(text)}` : `, ${text}`;
}

function withAction(
	ability: string,
	change: (wording: Wording) => Partial<AbilityAction>,
	self: string
): string {
	const parts = readAbility(ability, self);
	const hasOpening = !!parts.opening;
	const action = readAction(parts.rest, hasOpening);
	const next = { ...action, ...change(action.wording) };
	return writeAbility({ ...parts, rest: writeAction(next, hasOpening) }, self);
}

/** The ability with a new choice (none removes it), everything else kept. */
export function withChoice(ability: string, choice: Choice | undefined, self: string): string {
	return withAction(
		ability,
		(wording) => ({ choice: choice ? choiceText(choice, wording) : '' }),
		self
	);
}

/** The ability with a new result, one of `RESULT_PHRASES` ('' removes it), the rest kept. */
export function withResult(ability: string, result: string, self: string): string {
	return withAction(ability, (wording) => ({ result: inWording(result, wording) }), self);
}

/** The choice an ability makes after its opening, if it reads as one. */
export function abilityChoice(ability: string, self: string): Choice | undefined {
	const { rest, opening } = readAbility(ability, self);
	const { choice } = readAction(rest, !!opening);
	return choice ? readChoice(choice) : undefined;
}
