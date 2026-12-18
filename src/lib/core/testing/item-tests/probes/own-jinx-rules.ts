import { ownJinxRules } from '#lib/core/rules/jinxes/jinxes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'ownJinxRules',
	about:
		"The jinx rules `owner`'s rules block holds for `partner`, when the jinx is on the game's script; null when none.",
	game: true,
	args: { owner: { kind: 'character' }, partner: { kind: 'character' } },
	run: (input, { owner, partner }) => {
		const at = gameOf(input);
		return ownJinxRules(at.game, owner as string, partner as string, at.characters);
	}
};
