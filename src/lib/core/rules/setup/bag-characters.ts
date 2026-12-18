/**
 * Which characters stay out of the bag, read from TPI's `special` data so homebrew
 * characters are covered too. Imports neither the setup check nor the bag plan, so both can
 * use it (https://wiki.bloodontheclocktower.com/Setup).
 */
import type { Character, CharacterId, CharacterType, Script } from '#lib/core/data/types.ts';
import { scriptCharacterIds, type CharacterLookup } from '#lib/core/model/characters.ts';
import { trueCharacter } from '#lib/core/model/selectors.ts';
import type { Game, Reminder } from '#lib/core/model/types.ts';
import { setupModifierFor } from './setup-modifiers.ts';
import { rulesFor } from '#lib/core/rules/rules-for.ts';

function hasSpecial(character: Character, type: string, name: string): boolean {
	return character.special.some((s) => s.type === type && s.name === name);
}

export function isBagDisabled(character: Character): boolean {
	return hasSpecial(character, 'selection', 'bag-disabled');
}

/** Whether TPI's data lets the character itself go in the bag more than once (`bag-duplicate`). */
export function isBagDuplicate(character: Character): boolean {
	return hasSpecial(character, 'selection', 'bag-duplicate');
}

/**
 * The "Is The …" reminder a replace-character character leaves on its seat. Homebrew ones
 * may leave out "The" ("Is Imposter").
 */
export function replacementReminder(character: Character): Reminder | undefined {
	if (!hasSpecial(character, 'reveal', 'replace-character')) return undefined;
	const label = character.remindersGlobal.find((l) => /^is /i.test(l));
	return label ? { characterId: character.id, label } : undefined;
}

/**
 * A character with no token of its own in the bag that a player secretly is, marked with
 * its "Is The …" reminder once the tokens come back: the Drunk and the Marionette
 * (https://wiki.bloodontheclocktower.com/Drunk, https://wiki.bloodontheclocktower.com/Marionette).
 */
export function isReplacedAfterDraw(character: Character): boolean {
	return isBagDisabled(character) && replacementReminder(character) !== undefined;
}

/**
 * A selected character that is never dealt: bag-disabled with no stand-in (Lil' Monsta).
 * Its setup change still applies.
 */
export function isNotDealt(character: Character): boolean {
	return isBagDisabled(character) && !replacementReminder(character);
}

/**
 * The never-dealt characters on the script that are in play on this board, though no seat
 * holds them (Lil' Monsta, https://wiki.bloodontheclocktower.com/Lil%27_Monsta), so the night
 * walk-through has their steps: one whose `carrierIsDemon` token is on a player, or, once
 * players have characters, one of a type no seated player is, when no seated character's own
 * setup change sets that type's count (the Summoner's or the Atheist's game has no Demon
 * either). A guess from the board: the Storyteller can still skip the step.
 */
export function notDealtInPlay(game: Game, characters: CharacterLookup): CharacterId[] {
	const seated = game.seating.flatMap((s) => {
		const id = trueCharacter(game, s, characters);
		const character = id === undefined ? undefined : characters.get(id);
		return character ? [character] : [];
	});
	return scriptCharacterIds(game.script).filter((id) => {
		const character = characters.get(id);
		if (!character || !isNotDealt(character) || seated.some((c) => c.id === id)) return false;
		const carrier = rulesFor(game, id, characters)?.carrierIsDemon;
		const carried =
			carrier !== undefined &&
			game.seating.some((s) =>
				game.seats[s].reminders.some((r) => r.characterId === id && r.label === carrier)
			);
		if (carried) return true;
		if (seated.length === 0 || seated.some((c) => c.type === character.type)) return false;
		return !seated.some((c) =>
			setupModifierFor(c)?.ops.some((op) => op.kind === 'set' && op.type === character.type)
		);
	});
}

/**
 * Whether more than one copy of `character` may go in the bag, from TPI's `special` data:
 * - `bag-duplicate` on the character itself: the Village Idiot
 *   (https://wiki.bloodontheclocktower.com/Village_Idiot) and Legion
 *   (https://wiki.bloodontheclocktower.com/Legion);
 * - `good-duplicate` / `evil-duplicate` on a character in play, which lets good or evil
 *   characters repeat: the Pope (https://wiki.bloodontheclocktower.com/Pope) and the
 *   Atheist (https://wiki.bloodontheclocktower.com/Atheist);
 * - a homebrew setup bracket that adds copies of the character itself ("[+1 Hannibal]").
 * `inPlay` is everything selected plus the Fabled and Loric in play. `anyCharacter` is a
 * game rule that lets every character repeat (Duplicate Characters, Whale Buffet), except
 * those of the types it names.
 */
/** A game rule that lets characters repeat: every type but `notTypes`. */
export interface AnyDuplicates {
	notTypes?: readonly CharacterType[];
}

export function canDuplicate(
	character: Character,
	inPlay: readonly Character[],
	anyCharacter?: AnyDuplicates
): boolean {
	if (anyCharacter && !anyCharacter.notTypes?.includes(character.type)) return true;
	if (isBagDuplicate(character)) return true;
	if (setupModifierFor(character)?.copies?.some((n) => n > 0)) return true;
	return duplicatedByInPlay(character, inPlay);
}

/**
 * Whether a character in play lets `character`'s alignment repeat (`good-duplicate` /
 * `evil-duplicate`, or a rules block's own `duplicates`). Such a duplicate may also be one of
 * the Demon's bluffs (https://wiki.bloodontheclocktower.com/Pope).
 */
export function duplicatedByInPlay(character: Character, inPlay: readonly Character[]): boolean {
	const good = character.type === 'townsfolk' || character.type === 'outsider';
	const evil = character.type === 'minion' || character.type === 'demon';
	return inPlay.some((c) => {
		// A rules block's own list wins over TPI's data (the Pope: good ones only).
		const own = setupModifierFor(c)?.duplicates;
		if (own) return (good && own.includes('good')) || (evil && own.includes('evil'));
		return (
			(good && hasSpecial(c, 'selection', 'good-duplicate')) ||
			(evil && hasSpecial(c, 'selection', 'evil-duplicate'))
		);
	});
}

/**
 * How a character goes in the bag, as the Storyteller sets it for a homebrew character whose
 * script leaves it out (Trevor, backlog L25: Blood on Hope's Peak's Ultimate Imposter thinks
 * it is another character, like the Drunk, but its script has no `special` data):
 * - `dealt`: its own token goes in the bag;
 * - `replaces`: no token of its own; a player secretly is it, like the Drunk;
 * - `not-dealt`: never dealt (Lil' Monsta).
 */
export type BagRole = 'dealt' | 'replaces' | 'not-dealt';

export function bagRoleOf(character: Character): BagRole {
	if (!isBagDisabled(character)) return 'dealt';
	return hasSpecial(character, 'reveal', 'replace-character') ? 'replaces' : 'not-dealt';
}

/** The character with `role`, its other `special` entries kept as they were. */
export function withBagRole(character: Character, role: BagRole): Character {
	const special = character.special.filter(
		(s) =>
			!(s.type === 'selection' && s.name === 'bag-disabled') &&
			!(s.type === 'reveal' && s.name === 'replace-character')
	);
	if (role !== 'dealt') special.push({ type: 'selection', name: 'bag-disabled' });
	if (role !== 'replaces') return { ...character, special };
	special.push({ type: 'reveal', name: 'replace-character' });
	// A seat that secretly is it is marked with an "Is …" reminder; one is added if it has none.
	const marked = character.remindersGlobal.some((l) => /^is /i.test(l));
	return {
		...character,
		special,
		remindersGlobal: marked
			? character.remindersGlobal
			: [...character.remindersGlobal, `Is The ${character.name}`]
	};
}

/** The script with its homebrew character `id` set to `role`. */
export function scriptWithBagRole(script: Script, id: CharacterId, role: BagRole): Script {
	const own = script.entries.find((e) => e.kind === 'custom' && e.character.id === id);
	return own?.kind === 'custom'
		? scriptWithCharacter(script, withBagRole(own.character, role))
		: script;
}

/** The script with its own character of `character`'s id replaced by `character`. */
export function scriptWithCharacter(script: Script, character: Character): Script {
	return {
		...script,
		entries: script.entries.map((e) =>
			e.kind === 'custom' && e.character.id === character.id ? { kind: 'custom', character } : e
		)
	};
}
