import type { Character } from '#lib/core/data/index.ts';
import { nightOrder } from '#lib/core/rules/night/night-order.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'nightOrder',
	about:
		"The `first` or `other` night's order for the characters `inPlay` (ids) with `players` players, on the official night sheet: { steps: [{ id, afterDawn?, ... }], omitted }.",
	game: false,
	args: {
		night: { kind: 'choice', of: ['first', 'other'] },
		inPlay: { kind: 'characters' },
		players: { kind: 'players' }
	},
	run: (input, { night, inPlay, players }) => {
		const lookup = lookupOf(input);
		const characters = (inPlay as string[]).map((id): Character => {
			const found = lookup.get(id);
			if (!found) throw new Error(`no character "${id}"`);
			return found;
		});
		return nightOrder({
			night: night as 'first' | 'other',
			sheet: input.data.nightSheet,
			official: input.data.byId,
			inPlay: characters,
			players: players as number
		});
	}
};
