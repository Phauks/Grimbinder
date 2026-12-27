/**
 * The standard parts of an ability, for the Character builder (Trevor, 2026-10-18: "use [the
 * Standard Amy Order] as a basis so that creating ability has certain standard parts, rather
 * than being full custom (although still allow that)").
 *
 * An ability is still one piece of TPI-format text. This reads it as:
 * - its opening: the Sort Order phrase it starts with ("Each night*", "You start knowing"),
 *   from `SORT_ORDER_PHRASES`;
 * - the rest of the sentence, the user's own;
 * - its setup changes: the [bracketed] clauses, written as TPI writes them ("+2 Outsiders",
 *   "-1 or +1 Outsider", "No Demon", "+the King"), so `modifierFromText` reads them back
 *   for setup and the bag.
 * Changing a part rewrites only that part of the text; anything typed by hand stays.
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
	/** "+2 Outsiders", "-1 or +1 Outsider", "+0 to +2 Townsfolk". `to` is the second number. */
	| { kind: 'count'; type: SeatedType; from: number; to?: number; join?: 'or' | 'to' }
	/** "-? to +? Outsiders": the Storyteller picks how many. */
	| { kind: 'any'; type: SeatedType }
	/** "No Demon". */
	| { kind: 'none'; type: SeatedType }
	/** "+0 to +2 Village Idiots": more copies of this same character. */
	| { kind: 'copies'; from: number; to: number }
	/** "+the King": another character that must be in play. */
	| { kind: 'character'; id: CharacterId; name: CharacterName }
	/** Any other clause, kept as typed ("1 Townsfolk is evil"). */
	| { kind: 'text'; text: string };

export type SetupPartKind = SetupPart['kind'];

/** Each type's name, for one and for several, as the main game says them. */
const nameOf = (type: SeatedType, many: boolean): string =>
	typeWord(MAIN_GAME, type)[many ? 'many' : 'one'];

/** TPI writes curly quotes and true minus signs in places; compare them as plain ones. */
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

/** One clause as TPI writes it. `self` is this character's name, for copies. */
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

const BRACKET = /\s*\[([^\]]*)\]\s*$/;

export interface AbilityParts {
	/** The Sort Order phrase it opens with; '' when it opens with none of them. */
	opening: string;
	/** Everything after the opening, before the setup bracket. */
	rest: string;
	setup: SetupPart[];
}

/** The longest Sort Order phrase the text starts with, ending at a word boundary. */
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

/** The ability with a new opening phrase ('' removes it), the rest kept. */
export function withOpening(ability: string, opening: string, self: string): string {
	return writeAbility({ ...readAbility(ability, self), opening }, self);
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

/** "a player", "2 alive players (not yourself)", "half the alive players (rounded up)". */
const CHOICE = new RegExp(
	`^choose (an?|[1-9]\\d?|${SHARES.map((share) => SHARE_WORDS[share]).join('|')}) ` +
		'(?:(alive|living|dead) )?(player|character)s?' +
		'(?: \\((?:rounded (up|down)(, not yourself)?|(not yourself))\\))?(?![A-Za-z0-9])',
	'i'
);

/** Reads "choose 2 alive players" at the start of `text`; undefined when it says no such thing. */
export function readChoice(text: string): (Choice & { text: string }) | undefined {
	const m = CHOICE.exec(text);
	if (!m) return undefined;
	const [said, many, state, noun, rounded, notSelfToo, notSelf] = m.map((g) => g?.toLowerCase());
	const share = SHARES.find((s) => SHARE_WORDS[s] === many);
	const characters = noun === 'character';
	// "An alive character", "half the characters": not a choice the builder can write.
	if (characters && (state || (share && share !== 'any'))) return undefined;
	return {
		text: text.slice(0, said.length),
		// "A living player" means "an alive player" (Trevor, 2026-12-23: "are the same").
		who: characters ? 'characters' : state === 'dead' ? 'dead' : state ? 'alive' : 'players',
		count: share ?? (/^\d/.test(many) ? Number(many) : 1),
		rounded: rounded === 'down' ? 'down' : 'up',
		notSelf: !!(notSelfToo || notSelf)
	};
}

/** Whether the choice is a share of the players, which may need rounding. */
export const isShare = (count: Chooses['count']): boolean =>
	typeof count === 'string' && count !== 'any';

/** The choice as an ability says it, in TPI's words where it has them. */
export function choiceText({ who, count, rounded, notSelf }: Choice): string {
	const noun = {
		players: 'player',
		alive: 'alive player',
		dead: 'dead player',
		characters: 'character'
	}[who];
	const many =
		count === 1
			? `${who === 'alive' ? 'an' : 'a'} ${noun}`
			: `${typeof count === 'number' ? count : SHARE_WORDS[count]} ${noun}s`;
	const notes = [
		...(isShare(count) ? [`rounded ${rounded}`] : []),
		...(notSelf ? ['not yourself'] : [])
	];
	return `choose ${many}${notes.length ? ` (${notes.join(', ')})` : ''}`;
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

/*
 * What the ability does after its choice, from the clauses TPI's official abilities use most
 * (Trevor, 2026-10-18: "ability to be upgraded in character builder for common parts"). Counts
 * across the 156 official abilities in static/data/roles.json: "you learn" 19, "they are
 * poisoned" 4, "they are drunk" 3, "they are safe from the Demon" 1.
 */
export const RESULT_PHRASES: readonly string[] = [
	'you learn',
	'they are poisoned',
	'they are drunk',
	'they are safe from the Demon'
];

/** The part of an ability after its opening: who is chosen, what happens, and the rest. */
export interface AbilityAction {
	/** The choice as written (`readChoice` reads it), or ''. */
	choice: string;
	/** One of RESULT_PHRASES, or ''. */
	result: string;
	/** Everything after them, as typed. */
	tail: string;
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
 * Reads the text after the opening (`, choose a player: they are poisoned.`). After an
 * opening the action follows its comma; with no opening it starts the ability.
 */
export function readAction(rest: string, hasOpening: boolean): AbilityAction {
	const lead = hasOpening ? /^,\s*/.exec(rest) : /^/.exec(rest);
	if (!lead) return { choice: '', result: '', tail: rest };
	let s = rest.slice(lead[0].length);
	const choice = readChoice(s)?.text ?? '';
	if (choice) {
		s = s.slice(choice.length);
		const colon = /^:\s*/.exec(s);
		if (colon) s = s.slice(colon[0].length);
		else if (/^[A-Za-z0-9]/.test(s.trimStart())) return { choice: '', result: '', tail: rest };
	}
	const result = longestPhrase(s, RESULT_PHRASES);
	if (result) s = s.slice(result.length);
	if (!choice && !result) return { choice: '', result: '', tail: rest };
	return { choice, result, tail: s };
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Puts the action back together, as `readAction` reads it. */
export function writeAction(action: AbilityAction, hasOpening: boolean): string {
	const { choice, result, tail } = action;
	let text = choice;
	if (result) text += choice ? `: ${result}${tail}` : `${result}${tail}`;
	// After a choice, words go after its colon; "(not yourself...)" or "." follow it directly.
	else text += choice && /^[A-Za-z0-9]/.test(tail) ? `: ${tail}` : tail;
	// What is left when both parts are removed keeps its place after the opening's comma.
	if (!/^[A-Za-z0-9]/.test(text)) return text;
	return hasOpening ? `, ${text}` : capital(text);
}

function withAction(ability: string, change: Partial<AbilityAction>, self: string): string {
	const parts = readAbility(ability, self);
	const hasOpening = !!parts.opening;
	const action = { ...readAction(parts.rest, hasOpening), ...change };
	return writeAbility({ ...parts, rest: writeAction(action, hasOpening) }, self);
}

/** The ability with a new choice ('' removes it), everything else kept. */
export function withChoice(ability: string, choice: string, self: string): string {
	return withAction(ability, { choice }, self);
}

/** The ability with a new result ('' removes it), everything else kept. */
export function withResult(ability: string, result: string, self: string): string {
	return withAction(ability, { result }, self);
}

/** The choice an ability makes after its opening, if it reads as one. */
export function abilityChoice(ability: string, self: string): Choice | undefined {
	const { rest, opening } = readAbility(ability, self);
	const { choice } = readAction(rest, !!opening);
	return choice ? readChoice(choice) : undefined;
}
