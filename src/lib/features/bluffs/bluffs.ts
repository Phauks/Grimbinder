import type { CharacterId } from '#lib/core/data/index.ts';
import { rulesOf } from '#lib/core/data/rules-of.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { teamInfoFrom } from '#lib/core/data/ruleset/ports.ts';
import { believerBluffsFor, bluffsFor, type BluffsFor } from '#lib/core/rules/setup/bluffs-for.ts';
import type { Command } from '#lib/core/engine/index.ts';
import type { Character } from '#lib/core/data/types.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { trueCharacter, type CharacterLookup, type Game } from '#lib/core/model/index.ts';

/**
 * Where bluff sets live in `game.bluffs`: the Demon's set first, which must not hold
 * characters in play. The Storyteller may add more sets (Trevor, 2026-10-16); the second is
 * the Lunatic's while a Lunatic is in play. Only the Demon's set is checked against play.
 */
export const DEMON_SET = 0;
export const BELIEVER_SET = 1;

/** A set's bluffs with `id` added or taken out. Undefined when adding would pass `max`. */
export function toggleBluff(
	current: readonly CharacterId[],
	id: CharacterId,
	max: number
): CharacterId[] | undefined {
	if (current.includes(id)) return current.filter((x) => x !== id);
	return current.length < max ? [...current, id] : undefined;
}

/** Fills one set. Each comes after the ones before it, so any missing are made empty first. */
export function setBluffs(
	game: Game,
	set: number,
	characterIds: readonly CharacterId[]
): Extract<Command, { type: 'SetBluffs' }>[] {
	const missing = Array.from({ length: Math.max(0, set - game.bluffs.length) }, (_, i) => ({
		type: 'SetBluffs' as const,
		set: game.bluffs.length + i,
		characterIds: []
	}));
	return [...missing, { type: 'SetBluffs', set, characterIds: [...characterIds] }];
}

/**
 * The characters really in play: each seat's true character, so the Townsfolk a Drunk or
 * Marionette believes they are is not in play, and neither is the Demon a Lunatic is shown
 * (https://wiki.bloodontheclocktower.com/Drunk, /Marionette, /Lunatic). The Demon's bluffs
 * are good characters not in play (https://wiki.bloodontheclocktower.com/Demon).
 */
export function charactersReallyInPlay(game: Game, characters: CharacterLookup): Set<CharacterId> {
	const ids = new Set<CharacterId>();
	for (const seatId of game.seating) {
		const id = trueCharacter(game, seatId, characters);
		if (id !== undefined) ids.add(id);
	}
	return ids;
}

/** A character whose player believes they are the Demon (`believesType`: the Lunatic). */
export function believesDemon(id: CharacterId, characters: CharacterLookup): boolean {
	return rulesOf(id, characters)?.believesType === 'demon';
}

/**
 * The name of the one of `ids` who believes they are the Demon, whose bluff set is shown too: on
 * the Characters screen, `ids` are the characters chosen, as there are no seats yet.
 */
export function believerAmong(
	ids: Iterable<CharacterId>,
	characters: CharacterLookup
): string | undefined {
	for (const id of ids) if (believesDemon(id, characters)) return characters.get(id)?.name;
	return undefined;
}

/** The name of the character in play who believes they are the Demon, if there is one. */
export function believerInPlay(game: Game, characters: CharacterLookup): string | undefined {
	return believerAmong(charactersReallyInPlay(game, characters), characters);
}

/**
 * The Lunatic's bluffs, picked at random: "any three good character tokens", which "can even
 * be characters that are in play" (https://wiki.bloodontheclocktower.com/Lunatic). Never a
 * character who believes they are the Demon, whose own token would give them away.
 */
export function randomBelieverBluffs(
	choices: readonly CharacterId[],
	characters: CharacterLookup,
	count: number,
	random: () => number
): CharacterId[] {
	return randomBluffs(
		choices.filter((id) => !believesDemon(id, characters)),
		new Set(),
		count,
		random
	);
}

/**
 * The name of a bluff set: the one the Storyteller gave it (not the Demon's set, Trevor
 * 2026-10-17), else by position: the Demon's first, then "Set 2" and on, except that the
 * second set goes by the character who believes they are the Demon while one is in play
 * (`believer`, its name).
 */
export function bluffSetLabel(index: number, believer: string | undefined, name?: string): string {
	if (index === DEMON_SET) return t('bluffs.set.demon');
	if (name?.trim()) return name.trim();
	if (index === BELIEVER_SET && believer) return believer;
	return t('bluffs.set.numbered', { number: index + 1 });
}

/**
 * Who a set is shown to: the Demon's first, the second the Lunatic's while one is in play.
 * Undefined for a set the Storyteller added, which goes by its name.
 */
export function bluffSetFor(
	set: number,
	at: {
		script: Game['script'];
		/** Every character in play, rule characters too. */
		inPlay: readonly Character[];
		players: number;
		characters: CharacterLookup;
	}
): BluffsFor | undefined {
	const from = teamInfoFrom(rulesetOf(at.script));
	if (set === DEMON_SET) return bluffsFor(at.inPlay, at.players, from);
	const believer = at.inPlay.find((c) => believesDemon(c.id, at.characters));
	return set === BELIEVER_SET && believer
		? believerBluffsFor(believer, at.inPlay, at.players, from)
		: undefined;
}

/** A bluff set the Storyteller can show with "These characters are not in play". */
export interface ShowableBluffSet {
	set: number;
	label: string;
	characterIds: CharacterId[];
}

/**
 * The bluff sets in this game that have characters, in order (Trevor, 2026-10-16: any
 * number of sets). Empty sets are left out, so an empty list means none are chosen yet.
 */
export function showableBluffSets(game: Game, characters: CharacterLookup): ShowableBluffSet[] {
	const believer = believerInPlay(game, characters);
	return game.bluffs.flatMap((ids, set) =>
		ids.length > 0
			? [
					{
						set,
						label: bluffSetLabel(set, believer, game.bluffNames[set]),
						characterIds: [...ids]
					}
				]
			: []
	);
}

/**
 * Up to `count` bluffs picked at random from the choices shown (Trevor, 2026-10-18), never one
 * in play. Fewer when fewer are left; the Storyteller can still swap any of them.
 */
export function randomBluffs(
	choices: readonly CharacterId[],
	inPlay: ReadonlySet<CharacterId>,
	count: number,
	random: () => number
): CharacterId[] {
	const pool = choices.filter((id) => !inPlay.has(id));
	const out: CharacterId[] = [];
	while (out.length < count && pool.length > 0)
		out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
	return out;
}

/**
 * A set after a new pick: the locked bluffs stay where they are (as a locked character stays
 * through Random), the other places take `picked` in turn.
 */
export function aroundLocked(
	current: readonly CharacterId[],
	locked: ReadonlySet<CharacterId>,
	picked: readonly CharacterId[]
): CharacterId[] {
	const rest = [...picked];
	const out = current.flatMap((id) => (locked.has(id) ? [id] : rest.splice(0, 1)));
	return [...out, ...rest];
}

/**
 * Whether a Demon on the game's script has evil info, which is where the Demon learns their
 * bluffs. Classic Werewolf's Werewolves have none, so a Werewolf game shows no bluffs (Trevor,
 * 2026-12-17). A script with no Demon keeps them, as Blood on the Clocktower does.
 */
export function demonsLearnBluffs(game: Game, characters: CharacterLookup): boolean {
	const demons = game.script.entries.flatMap((e) => {
		const c = e.kind === 'custom' ? e.character : characters.get(e.id);
		return c?.type === 'demon' ? [c.id] : [];
	});
	return demons.length === 0 || demons.some((id) => !rulesOf(id, characters)?.evilInfo?.none);
}
