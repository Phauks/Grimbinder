import { madAsPartners } from '#lib/core/rules/jinxes/jinxes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'madAsPartners',
	about: 'The characters a jinx on the script lets `owner` make a player mad as, beyond its own.',
	game: true,
	args: { owner: { kind: 'character' } },
	run: (input, { owner }) => {
		const at = gameOf(input);
		return madAsPartners(at.game, owner as string, at.characters);
	}
};
