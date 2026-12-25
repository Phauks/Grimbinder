/**
 * The characters an info token on a night step is shown with, ready filled in (Trevor,
 * 2026-10-24): the character's `infoTokenCharacters` rule, with `self` read as the
 * character itself and `chosen` as the true character of the player the Storyteller taps
 * (the Dreamer's), and `given` as the ability it gave a player (the Boffin's good
 * character). The Storyteller can still change them.
 */
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { onNightKillTeam, startingAlignment } from '#lib/core/data/ruleset/ports.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import {
	type Alignment,
	type Character,
	type CharacterId,
	type CharacterType
} from '#lib/core/data/index.ts';
import {
	cardWords,
	infoTokensNamedIn,
	MAX_ASKED_CHARACTERS,
	NUMBER_INFO_TOKEN,
	infoTokenName,
	infoTokenOf,
	type InfoToken
} from '#lib/core/data/info-tokens.ts';
import {
	ruleEntries,
	type InfoTokenCharacterRules,
	type InfoTokenCharacters
} from '#lib/core/data/parts/info-token-characters.ts';
import type { CharacterLookup } from '#lib/core/model/characters.ts';
import { trueCharacter, typeOf } from '#lib/core/model/selectors.ts';
import type { Game } from '#lib/core/model/types.ts';
import { prepValueKey } from '#lib/core/rules/day/day-reminders.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';
import type { NightTextLine } from './night-text.ts';

/** The characters filled in, and how many the card may show in all on this step. */
export interface FilledInfoToken {
	characterIds: readonly CharacterId[];
	upTo: number;
	/** A player is tapped first, and their true character goes at this place (`chosen`). */
	chosenAt?: number;
	/** The rest are picked from this alignment's characters (the Dreamer's other token). */
	othersAlignment?: Alignment;
	/** Within `others`: the opposite alignment to the chosen character's. */
	othersOpposite?: true;
	/** Shown to the player in random order. */
	shuffle?: true;
	/** Shown to the player with good characters above evil ones (the Dreamer's). */
	goodFirst?: true;
	/**
	 * Another of the step's cards, shown just before this one, together (`after`: the
	 * Cerenovus's "This character selected you", then "You are mad as").
	 */
	before?: { token: InfoToken; characterIds: readonly CharacterId[] };
}

/** What a step's cards are filled in from, beyond its character's rules. */
export interface FillContext {
	/** The game's prep values, for a `value` place. */
	prepValues?: Readonly<Record<string, string>>;
	/** The game, for a `demon` or `marked` place. */
	game?: Game;
	characters?: CharacterLookup;
	/** The script played, for its game's words and cards, when there is no game yet. */
	script?: Game['script'];
	/** The characters the step changed players into tonight, the latest last (`changed`). */
	changed?: readonly CharacterId[];
}

/** One card a night step offers, with what its rules fill in. */
export interface StepCard {
	token: InfoToken;
	filled?: FilledInfoToken;
}

/**
 * A character's `infoTokenCharacters` rule: in the context's game when it has one (`rulesFor`,
 * so jinx patches apply), else from the rules block the character carries.
 */
export function infoTokenCharacterRulesOf(
	character: Pick<Character, 'id' | 'edition' | 'rules'>,
	{ game, characters }: FillContext = {}
): InfoTokenCharacterRules | undefined {
	const rules = game && characters ? rulesFor(game, character.id, characters) : character.rules;
	return rules?.infoTokenCharacters;
}

/**
 * The info tokens a character's step offers: those its night text names, in the order it
 * names them, then those its rules offer though the text doesn't name them (the Dreamer's).
 */
export function stepInfoTokens(
	character: Pick<Character, 'id' | 'edition' | 'rules'>,
	text: string | undefined,
	context: FillContext = {}
): InfoToken[] {
	const ruleset = rulesetOf(context.game?.script ?? context.script);
	const named = infoTokensNamedIn(text, ruleset);
	const offered = Object.entries(infoTokenCharacterRulesOf(character, context) ?? {}).flatMap(
		([id, rule]) => {
			const token = infoTokenOf(id, ruleset);
			const offers = ruleEntries(rule).some((e) => e.offer);
			return offers && token && !named.includes(token) ? [token] : [];
		}
	);
	return [...named, ...offered];
}

/**
 * The cards a night step offers (`stepInfoTokens`), one per rule entry when a rule lists
 * several (the Snake Charmer's two "You are"), each filled in by `fillCard`. `own` is the
 * step's own rules, which win over its character's for the tokens they name (a player
 * woken to learn a changed character is shown that character).
 */
export function stepInfoCards(
	character: Pick<Character, 'id' | 'edition' | 'rules'>,
	text: string | undefined,
	context: FillContext = {},
	own?: InfoTokenCharacterRules
): StepCard[] {
	const rules: InfoTokenCharacterRules = {
		...infoTokenCharacterRulesOf(character, context),
		...own
	};
	const tokens = stepInfoTokens(character, text, context);
	const fill = (token: InfoToken, entry: InfoTokenCharacters) =>
		token.asks?.characters ? fillCard(character, entry, token.asks.characters, context) : undefined;
	return tokens.flatMap((token) => {
		const entries = ruleEntries(rules[infoTokenName(token)]);
		if (entries.length === 0) return [{ token }];
		if (entries.every((e) => e.omit)) return [];
		return entries.flatMap((entry): StepCard[] => {
			if (entry.whileMarked && !marks(character.id, entry.whileMarked, context.game)) return [];
			const filled = fill(token, entry);
			const lead = entry.after
				? infoTokenOf(entry.after, rulesetOf(context.game?.script ?? context.script))
				: undefined;
			if (!lead) return [filled ? { token, filled } : { token }];
			const leadEntry = ruleEntries(rules[lead.id])[0];
			const leadFilled = leadEntry ? fill(lead, leadEntry) : undefined;
			// A card with no characters of its own still carries the card shown before it.
			const own = filled ?? { characterIds: [], upTo: 0 };
			return [
				{
					token,
					filled: { ...own, before: { token: lead, characterIds: leadFilled?.characterIds ?? [] } }
				}
			];
		});
	});
}

/** Whether `characterId`'s reminder `label` is on a player in `game`. */
function marks(characterId: CharacterId, label: string, game: Game | undefined): boolean {
	return !!game?.seating.some((s) =>
		game.seats[s]?.reminders.some((r) => r.characterId === characterId && r.label === label)
	);
}

/**
 * The card a step that gives a number shows that number on (Trevor, 2026-10-18: a number
 * instead of fingers): one its rules offer that asks for a number, such as the Duchess's
 * "Evil visitors" (Trevor, 2026-12-16), else the standard "Your number is".
 */
export function stepNumberCard(cards: readonly StepCard[]): InfoToken {
	const own = cards.find((c) => c.token.asks?.value?.kind === 'number')?.token;
	return own ?? NUMBER_INFO_TOKEN;
}

/**
 * A step's cards placed on the night text lines that name them (Trevor, 2026-11-06: "tie the
 * show info tokens to those lines"): each info token a line names takes the first card for
 * that token not yet placed, in reading order, so the Snake Charmer's two "You are" lines get
 * its two cards in turn. A card shown just after another (`before`: the Cerenovus's "You are
 * mad as" after "This character selected you") takes that card's place, as its one eye shows
 * both (Trevor, 2026-12-17: the Cerenovus's two eyes, "one of them is unnecessary"); a card
 * no line names goes on the first line (Trevor, 2026-11-09: "if a token would be applied, it
 * should showcase in that step"). `rest` holds cards only when there are no lines.
 */
export function cardsOnLines(
	lines: readonly NightTextLine[],
	cards: readonly StepCard[]
): { onLine: StepCard[][]; rest: StepCard[] } {
	const left = withFollowers(cards);
	// A card that stands for the one it follows is found by that card's words.
	const words = (c: StepCard) => cardWords((c.filled?.before?.token ?? c.token).text);
	const onLine = lines.map((line) =>
		line.flatMap((s) => {
			if (s.kind !== 'info') return [];
			const label = cardWords(s.label);
			const at = left.findIndex((c) => words(c) === label);
			if (at < 0) return [];
			// Every card that stands for this token: the Barista's two, one per effect.
			const first = left[at];
			const same = left.filter((c) => c === first || (first.filled?.before && words(c) === label));
			for (const c of same) left.splice(left.indexOf(c), 1);
			return same;
		})
	);
	if (lines.length === 0) return { onLine, rest: left };
	for (const card of left) onLine[0].push(card);
	return { onLine, rest: [] };
}

/**
 * `cards` with each card that another is shown just after (`before`) left out where that
 * other card takes its place, as the other shows both.
 */
function withFollowers(cards: readonly StepCard[]): StepCard[] {
	const led = new Set(cards.flatMap((c) => (c.filled?.before ? [c.filled.before.token.id] : [])));
	return cards.filter((c) => c.filled?.before || !led.has(c.token.id));
}

/**
 * What `character`'s step fills in on the info token `tokenId`, which shows up to `count`
 * characters on its own; nothing when its rules say nothing. Its first card when its rules
 * list several. A `chosen` place is left out of `characterIds` until `withChosen` fills it; a
 * `value` place holds the character entered as that prep value in `prepValues` (the
 * game's), left out until one is entered.
 */
export function filledInfoToken(
	character: Pick<Character, 'id' | 'edition' | 'rules'>,
	tokenId: string,
	count: number,
	prepValues?: Readonly<Record<string, string>>
): FilledInfoToken | undefined {
	const rule = ruleEntries(infoTokenCharacterRulesOf(character)?.[tokenId])[0];
	return rule ? fillCard(character, rule, count, { prepValues }) : undefined;
}

/** The Demon in play's true character: a living one's first. */
function demonInPlay(game: Game, characters: CharacterLookup): CharacterId | undefined {
	const demons = game.seating.filter((s) => typeOf(game, s, characters) === 'demon');
	const seat = demons.find((s) => !game.seats[s]?.dead) ?? demons[0];
	return seat ? trueCharacter(game, seat, characters) : undefined;
}

/**
 * The character token of the player carrying `character`'s reminder `token`: the ability
 * the Apprentice holds, not the Apprentice they truly are.
 */
function markedBy(game: Game, characterId: CharacterId, token: string): CharacterId | undefined {
	const seat = game.seating.find((s) =>
		game.seats[s]?.reminders.some((r) => r.characterId === characterId && r.label === token)
	);
	return seat ? game.seats[seat]?.characterId : undefined;
}

/**
 * The character the player carrying `characterId`'s `token` is mad as (`madAs` on it). With
 * two tokens mad as different characters (a Cerenovus acting twice) the card is left for the
 * Storyteller to fill, as the game can't tell which player is being woken.
 */
function madAsBy(game: Game, characterId: CharacterId, token: string): CharacterId | undefined {
	const found = new Set<CharacterId>();
	for (const s of game.seating)
		for (const r of game.seats[s]?.reminders ?? [])
			if (r.characterId === characterId && r.label === token && r.madAs) found.add(r.madAs);
	return found.size === 1 ? [...found][0] : undefined;
}

/** The character whose ability `characterId` gave a player (`givesAbility`), first in seating. */
function givenBy(game: Game, characterId: CharacterId): CharacterId | undefined {
	return game.seating
		.flatMap((s) => game.seats[s]?.abilities ?? [])
		.find((held) => held.via === characterId)?.characterId;
}

/** One card's places filled in from `context`; a place nothing fills yet is left out. */
export function fillCard(
	character: Pick<Character, 'id'>,
	rule: InfoTokenCharacters,
	count: number,
	{ prepValues, game, characters, changed }: FillContext = {}
): FilledInfoToken {
	const chosenAt = rule.characters.indexOf('chosen');
	const one = (id: CharacterId | undefined) => (id ? [id] : []);
	return {
		characterIds: rule.characters.flatMap((c): CharacterId[] => {
			switch (c) {
				case 'chosen':
					return [];
				case 'self':
					return [character.id];
				case 'value':
					return one(rule.value && prepValues?.[prepValueKey(character.id, rule.value)]);
				case 'demon':
					return one(game && characters && demonInPlay(game, characters));
				case 'marked':
					return one(game && rule.token && markedBy(game, character.id, rule.token));
				case 'mad':
					return one(game && rule.token && madAsBy(game, character.id, rule.token));
				case 'changed':
					return one(changed?.at(-1));
				case 'given':
					return one(game && givenBy(game, character.id));
				default:
					return [c];
			}
		}),
		upTo: rule.upTo === 0 ? 0 : Math.max(rule.upTo ?? count, rule.characters.length),
		...(chosenAt >= 0 ? { chosenAt } : {}),
		...(rule.others === 'opposite-alignment' ? { othersOpposite: true as const } : {}),
		...(rule.shuffle ? { shuffle: true as const } : {}),
		...(rule.order === 'good-first' ? { goodFirst: true as const } : {})
	};
}

/**
 * `filled` once the player the Storyteller tapped is known: their true character in the
 * `chosen` place, and the alignment the rest are picked from (the other one to theirs, by
 * character type: a good token and an evil one for the Dreamer). With `mustBeFalse` (the
 * Vortox makes the waking Townsfolk's information false,
 * https://wiki.bloodontheclocktower.com/Vortox) the true character is not filled in and the
 * Storyteller picks every character.
 */
export function withChosen(
	filled: FilledInfoToken,
	chosen: Character,
	mustBeFalse = false,
	ruleset: Ruleset = MAIN_GAME
): FilledInfoToken {
	if (filled.chosenAt === undefined) return filled;
	if (mustBeFalse) return blankCard(filled);
	const ids = [...filled.characterIds];
	ids.splice(filled.chosenAt, 0, chosen.id);
	const alignment = startingAlignment(ruleset, chosen.type);
	// The first other team its dealt types start on: evil for good in Clocktower, and good for evil.
	const opposite = ruleset.types.find((t) => t.alignment && t.alignment !== alignment)?.alignment;
	return {
		characterIds: ids,
		upTo: filled.upTo,
		...(filled.before ? { before: filled.before } : {}),
		...(filled.shuffle ? { shuffle: true as const } : {}),
		...(filled.goodFirst ? { goodFirst: true as const } : {}),
		...(filled.othersOpposite && alignment && opposite ? { othersAlignment: opposite } : {})
	};
}

/**
 * `filled` blank: the chosen player's true character left out and every other character free
 * to pick, for information that may be false (Trevor, 2026-12-17, the drunk Dreamer: "it should
 * give me a blank choice", so no custom card is made on the side). What the rules fill besides
 * the chosen player stays, and so does how the card is ordered and what it is shown after.
 */
export function blankCard(filled: FilledInfoToken): FilledInfoToken {
	return {
		characterIds: filled.characterIds,
		upTo: filled.upTo,
		...(filled.before ? { before: filled.before } : {}),
		...(filled.shuffle ? { shuffle: true as const } : {}),
		...(filled.goodFirst ? { goodFirst: true as const } : {})
	};
}

/**
 * The blank card behind "Any other" on a step that shows characters with no card of its own
 * (the Washerwoman's Townsfolk, the Undertaker's character, the Godfather's Outsiders): no
 * words, as the true rows show the tokens alone, and nothing filled in.
 */
export const BLANK_CHARACTERS_TOKEN: InfoToken = {
	id: 'blank-characters',
	text: '',
	source: 'standard',
	asks: { characters: 1 }
};

/**
 * "Any other" for information that may be false (Trevor, 2026-12-17: "any role that receives
 * multi-faceted information, when they could or would receive poisoned/drunk information,
 * needs a blank card"): `count` places, between 1 and the most a card shows, every character
 * free to pick.
 */
export function blankCharacters(count = 1): Required<StepCard> {
	const upTo = Math.min(Math.max(count, 1), MAX_ASKED_CHARACTERS);
	return { token: BLANK_CHARACTERS_TOKEN, filled: { characterIds: [], upTo } };
}

/** `ids` in random order (`random` returns [0, 1)), for a card that shuffles them. */
export function shuffled<T>(ids: readonly T[], random: () => number = Math.random): T[] {
	const out = [...ids];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

/**
 * The characters `ids` in the order the player sees them on `filled`'s card: random for a
 * card that shuffles; good above evil for one that puts good first (Trevor, 2026-10-27: the
 * Dreamer's good character on top, whichever is true), keeping the order within each; else
 * as picked. `typeOf` gives a character's type (a Traveller's has no alignment and keeps
 * its place among the good).
 */
export function shownOrder(
	filled: FilledInfoToken | undefined,
	ids: readonly CharacterId[],
	typeOf: (id: CharacterId) => CharacterType | undefined,
	random: () => number = Math.random,
	ruleset: Ruleset = MAIN_GAME
): CharacterId[] {
	if (filled?.shuffle) return shuffled(ids, random);
	if (!filled?.goodFirst) return [...ids];
	const evil = (id: CharacterId) => {
		const type = typeOf(id);
		return type !== undefined && onNightKillTeam(ruleset, type);
	};
	return [...ids.filter((id) => !evil(id)), ...ids.filter(evil)];
}
