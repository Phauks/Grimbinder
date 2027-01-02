/**
 * The words of the game being played (Trevor, 2026-12-17: names come from the social deduction
 * game). A screen showing a game names its ruleset here; everything that names a character type
 * reads it, so a Werewolf game says Villagers and Werewolves, never Townsfolk and Demons. With no
 * game open, the main game's words.
 */
import { untrack } from 'svelte';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import {
	isRuleType,
	joinsGame,
	shownTypeOf,
	typeOrder,
	typeWord
} from '#lib/core/data/ruleset/ports.ts';
import {
	dayName,
	hasNights,
	nightName,
	nightOrderHeading,
	phaseTitle,
	startsWithDay
} from '#lib/core/data/ruleset/round-names.ts';
import { gameFeatures, type GameFeatures } from '#lib/core/data/ruleset/features.ts';
import type { PhaseRuns } from '#lib/core/data/ruleset/parts/rounds.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { termWords } from '#lib/core/data/ruleset/term-words.ts';
import { inTypeWords } from '#lib/core/data/ruleset/type-text.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import type { Alignment, Character, CharacterType } from '#lib/core/data/types.ts';
import {
	defaultAlignment,
	teamTone,
	typeTone,
	type TeamTone,
	type TypeTone
} from '#lib/core/data/character-type.ts';
import type { ItemLanguages, Words } from '#lib/core/workshop/languages/item-languages.ts';
import { reminderIn, rulesetIn } from '#lib/core/workshop/languages/shown-words.ts';
import { readWords } from '#lib/features/scripts/shown-script.ts';
import { locale, t } from '#lib/i18n/locale.svelte.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';

let active = $state.raw<Ruleset>(MAIN_GAME);

/** The ruleset of the game on screen, or the app's main game's. */
export function gameRuleset(): Ruleset {
	return active;
}

/** The words of the script on screen, in the reader's language when it is in it. */
let words = $state.raw<Words>();

/** What a character's reminder reads on screen: the script's own label, or its translation. */
export const reminderWord = (character: Character | undefined, label: string): string =>
	character ? reminderIn(character, label, words) : label;

/** One mounted screen's game, and its words. */
interface Claim {
	ruleset: Ruleset;
	words: Words | undefined;
}

/** The screens naming a game, oldest first: the newest is the one on screen. */
const claims: Claim[] = [];

/** How many mounted screens are any game's: their words show while none names a game. */
let shared = 0;

/** Shows the newest claim's game, or the main game's when no screen names one. */
function show(): void {
	const top = claims.at(-1);
	active = top?.ruleset ?? MAIN_GAME;
	words = top?.words;
	locale.useGame(active, !top && shared > 0);
	// The game's own settings, from its Settings tab.
	preferences.game = active.id;
}

/**
 * Shows a screen's game in its own words while the calling component is mounted. Call it in a
 * component's script; `get` may return nothing while the game is still opening. `languages` are
 * the script's, when the screen shows one. A dialog's game gives way to its screen's again.
 */
export function useGameWords(
	get: () => Ruleset | undefined,
	languages?: () => ItemLanguages | undefined
): void {
	$effect(() => {
		const own = get();
		if (!own) return;
		const read = readWords(languages?.());
		const claim = { ruleset: rulesetIn(own, read), words: read };
		claims.push(claim);
		untrack(show);
		return () => {
			claims.splice(claims.indexOf(claim), 1);
			untrack(show);
		};
	});
}

/**
 * Says "host" and "table" while the calling component is mounted, for a screen of any game, which
 * may have no Storyteller and no grim: the Room, joining one, a table, a card or party game. A
 * screen that names its game (`useGameWords`) keeps that game's words.
 */
export function useSharedWords(): void {
	$effect(() => {
		shared++;
		untrack(show);
		return () => {
			shared--;
			untrack(show);
		};
	});
}

/** A character type's colour family in the current game: its starting alignment's. */
export function gameTypeTone(type: CharacterType): TypeTone | undefined {
	return typeTone(type, active);
}

/** The colour a team wears in the current game; none for a team its file gives no colour. */
export function gameTeamTone(alignment: Alignment | undefined): TeamTone | undefined {
	return teamTone(alignment, active);
}

/**
 * The game a character belongs to: the one on screen, unless it comes with another bundled
 * game (a Werewolf in the Library).
 */
function gameOf(character: Pick<Character, 'game'>): Ruleset {
	const { game } = character;
	return (game !== undefined && game !== active.id && rulesetById(game)) || active;
}

/** The alignment a character starts with in its own game. */
export function startsOn(character: Pick<Character, 'type' | 'game'>): Alignment | undefined {
	return defaultAlignment(character.type, gameOf(character));
}

/**
 * The colour a character's badge, row or token wears: its team's, by the player's alignment
 * where one is known, else its type's own (a Traveller's split, the Fabled gold, the Loric
 * green). None for a character of no team.
 */
export function characterTone(
	character: Pick<Character, 'type' | 'game'>,
	alignment?: Alignment
): TypeTone | undefined {
	const game = gameOf(character);
	return alignment === undefined ? typeTone(character.type, game) : teamTone(alignment, game);
}

/** Every character type, the current game's first, in the order lists show them. */
export function gameTypeOrder(): CharacterType[] {
	return typeOrder(active);
}

/**
 * The name of the game's night killer, the type behind the "demon" death cause: Clocktower's
 * Demon, Werewolf's Werewolf, Mafia's Mafioso. A game with none says Demon.
 */
export function nightKillerLabel(): string {
	return typeLabel(active.types.find((t) => t.nightKill)?.id ?? 'demon');
}

/** One character type's name, in the game's words. */
export function typeLabel(type: CharacterType): string {
	return typeWord(active, type).one;
}

/** One of a character type with its article: "a Demon", "an Outsider". */
export function typeWithArticle(type: CharacterType): string {
	return inTypeWords(`{${type}_a}`, active);
}

/** Text that names character types as `{demon_one}` does, in the game's words (`type-text.ts`). */
export function typeText(text: string): string {
	return inTypeWords(text, active);
}

/** A group of a character type, in the game's words. */
export function typePlural(type: CharacterType): string {
	return typeWord(active, type).many;
}

/** Whether the game has this character type at all (Werewolf has no Travellers or Fabled). */
export function gameHasType(type: CharacterType): boolean {
	return active.types.some((t) => t.id === type);
}

/** Whether the game's characters of this type join beyond the table (Travellers). */
export function typeJoinsGame(type: CharacterType | undefined): boolean {
	return joinsGame(active, type);
}

/** The game's type that joins beyond the table (Travellers), if it has one. */
export function gameJoinsType(): CharacterType | undefined {
	return typeOrder(active).find((type) => joinsGame(active, type));
}

/** Whether this type is one of the game's rules, never seated (Fabled, Loric). */
export function gameRuleType(type: CharacterType | undefined): boolean {
	return isRuleType(active, type);
}

/**
 * The type whose group lists this type's characters: Ultimate Werewolf shows its Minion and
 * Sorceress with the Werewolves (Trevor, 2026-12-18), though the rules tell them apart.
 */
export function shownType<T extends CharacterType>(type: T): T {
	return shownTypeOf(active, type);
}

/** Whether the game shows a group of this type: it has the type, not shown with another. */
export function gameShowsType(type: CharacterType): boolean {
	return gameHasType(type) && shownType(type) === type;
}

/** How a seat's status names a player the day eliminated: "Executed" in Clocktower. */
export function eliminatedLabel(): string {
	return termWords(active).Eliminated;
}

/** Night `number` (counted from 1) in the game's words: "Night 1", "Night 0" or "Prologue". */
export function nightLabel(number: number): string {
	return nightName(active, number);
}

/** Day `number` in the game's words. */
export function dayLabel(number: number): string {
	return dayName(active, number);
}

/** The tab of every night or every day, in the game's words: "Night", "Day" or "Round". */
export function phaseTab(runs: PhaseRuns): string {
	return phaseTitle(active, runs) || t(runs === 'night' ? 'room.pane.night' : 'room.pane.day');
}

/** What the game on screen has, for the shared views that show only that. */
export const featuresHere = (): GameFeatures => gameFeatures(active);

/** Whether the game on screen has nights; without them no night order shows. */
export function gameHasNights(): boolean {
	return hasNights(active);
}

/**
 * When something in the log of day `number` happened: that day, or, before the first one, the
 * first night; a game that opens with a day has only Setup there.
 */
export function loggedOn(number: number): string {
	if (number > 0) return dayLabel(number);
	return startsWithDay(active) ? t('day.setup') : nightLabel(1);
}

/** The night order's heading for the first night, or every later night, in the game's words. */
export function nightOrderLabel(night: 'first' | 'other'): string {
	return nightOrderHeading(active, night);
}

/**
 * A team's name in the game's words ("Good", "Werewolves"). Good and Evil are the default
 * words for a game that names no team of that id (Trevor, 2026-12-18: "team words being good
 * and evil are fine as default"); any other team the game doesn't name shows its id.
 */
export function alignmentLabel(id: string, ruleset: Ruleset = active): string {
	const named = ruleset.alignments.find((a) => a.id === id)?.name;
	if (named) return named;
	if (id === 'good') return t('characters.good');
	if (id === 'evil') return t('characters.evil');
	return id;
}

/** Who won, in the game's words: "Good won", "Vampires won" or "Winner not recorded". */
export function winnerText(winner: Alignment | undefined): string {
	return winner === undefined
		? t('history.noWinner')
		: t('history.teamWon', { team: alignmentLabel(winner) });
}

/** The end a condition gives a team: "Good wins", or "Vampires win" for a team named as many. */
export function teamWinsText(team: Alignment): string {
	const label = alignmentLabel(team);
	const one = label === t('characters.good') || label === t('characters.evil');
	return t(one ? 'history.teamWins' : 'history.teamWin', { team: label });
}

/** The teams that can win the game, in its own order, with those `formed` as it was played. */
export function winningTeamIds(formed: readonly string[] = []): string[] {
	return active.alignments
		.filter((a) => a.win.length > 0 || formed.includes(a.id))
		.map((a) => a.id);
}

/** A team's name in the middle of a sentence: "3 good alive", "3 villagers alive". */
export function alignmentWord(id: string, ruleset: Ruleset = active): string {
	const label = alignmentLabel(id, ruleset);
	return label.charAt(0).toLocaleLowerCase() + label.slice(1);
}
