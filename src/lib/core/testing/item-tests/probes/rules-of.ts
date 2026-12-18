import { rulesOf } from '#lib/core/data/rules/index.ts';
import { lookupOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'rulesOf',
	about: "`characterId`'s rules block, as the game's characters carry it; null when it has none.",
	game: false,
	args: { characterId: { kind: 'character' } },
	run: (input, { characterId }) => rulesOf(characterId as string, lookupOf(input))
};
