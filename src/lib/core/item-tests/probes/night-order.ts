import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { nightSheetOf } from '#lib/core/rules/night/game-sheet.ts';
import { nightOrder, noTeamInfo } from '#lib/core/rules/night/night-order.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nightOrder',
	about:
		'The night order on the `night` for `inPlay` (else the characters cast) and `players` (else the size of the cast), from the night sheet, with the official characters to place a homebrew one: { night, steps: [{ id, notes, ... }], omitted }.',
	game: false,
	args: {
		night: { kind: 'choice', of: ['first', 'other'] },
		inPlay: { kind: 'characters', optional: true },
		players: { kind: 'players', optional: true }
	},
	run: (input, { night, inPlay, players }) => {
		const lookup = lookupOf(input);
		const game = input.at?.game;
		const ids =
			(inPlay as string[] | undefined) ??
			game?.seating.flatMap((id) => game.seats[id].characterId ?? []) ??
			[];
		const count = (players as number | undefined) ?? game?.seating.length;
		if (count === undefined) throw new Error('nightOrder needs `players` or a cast');
		return nightOrder({
			...noTeamInfo(input.script),
			night: night as 'first' | 'other',
			sheet: nightSheetOf(rulesetOf(input.script), input.data),
			official: input.data.byId,
			players: count,
			inPlay: ids.flatMap((id) => {
				const found = lookup.get(id);
				if (!found && inPlay !== undefined) throw new Error(`no character "${id}"`);
				return found ? [found] : [];
			})
		});
	}
};
