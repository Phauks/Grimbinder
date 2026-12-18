import type { Character } from '#lib/core/data/index.ts';
import { nightOrder } from '#lib/core/rules/night/night-order.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nightOrder',
	about:
		'The night order of the `night` (first or other) with the characters `inPlay` and `players` players: its `steps` ({ id, notes, ... }) and the steps it leaves out.',
	game: false,
	args: {
		night: { kind: 'choice', of: ['first', 'other'] },
		inPlay: { kind: 'characters' },
		players: { kind: 'players' }
	},
	run: (input, { night, inPlay, players }) => {
		const lookup = lookupOf(input);
		return nightOrder({
			night: night as 'first' | 'other',
			sheet: input.data.nightSheet,
			official: input.data.byId,
			inPlay: (inPlay as string[]).map((id): Character => {
				const found = lookup.get(id);
				if (!found) throw new Error(`no character "${id}"`);
				return found;
			}),
			players: players as number
		});
	}
};
