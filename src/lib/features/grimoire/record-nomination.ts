import type { CharacterLookup, Game, SeatId } from '#lib/core/model/index.ts';
import {
	characterNominationPrompts,
	seatNominations,
	type CharacterNominationPrompt
} from '#lib/core/rules/day/nominations.ts';
import {
	nominationPrompts,
	ruleSources,
	type NominationPrompt
} from '#lib/core/rules/rule-sources.ts';
import type { Grimoire } from './grimoire.svelte.ts';

/**
 * Records, changes or clears one side of a seat's nomination today (Track nominations), in
 * the game's day log: `made` is who the seat nominated, `received` who nominated it. `other`
 * undefined clears it. Shared by the seat sheet's rows and the board's nomination marks.
 * `another`: the seat may nominate again today (the Banshee killed by the Demon, the Butcher
 * after the day's first execution), so a choice records a new nomination instead of changing
 * its latest, and None still clears the latest.
 * Returns the pair when a nomination was recorded or changed, for what it sets off.
 */
export function recordNomination(
	grimoire: Grimoire,
	seatId: SeatId,
	side: 'made' | 'received',
	other: SeatId | undefined,
	another = false
): { nominator: SeatId; nominee: SeatId } | undefined {
	const today = seatNominations(grimoire.game, seatId);
	const latest = side === 'made' ? today.made : today.received;
	const entry = other && another && side === 'made' ? undefined : latest;
	if (!other) {
		if (entry) grimoire.run({ type: 'RemoveDayEntry', entryId: entry.entryId });
		return undefined;
	}
	const pair =
		side === 'made' ? { nominator: seatId, nominee: other } : { nominator: other, nominee: seatId };
	const done = grimoire.run(
		entry
			? { type: 'EditNomination', entryId: entry.entryId, ...pair }
			: { type: 'Nominate', ...pair }
	);
	return done ? pair : undefined;
}

/** What a recorded nomination sets off: the game's special rules, then characters' abilities. */
export function nominationAsks(
	game: Game,
	nomination: { nominator: SeatId; nominee: SeatId },
	characters: CharacterLookup,
	files: Parameters<typeof ruleSources>[2]
): (NominationPrompt | CharacterNominationPrompt)[] {
	return [
		...nominationPrompts(game, nomination, ruleSources(game, characters, files), characters),
		...characterNominationPrompts(game, nomination, characters)
	];
}
