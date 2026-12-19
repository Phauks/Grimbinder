import { minionsLeft } from '#lib/core/rules/abilities/becomes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'minionsLeft',
	about:
		'How many Minions the setup sheet calls for beyond those in play now (plus `extra`), for a character that makes Minions.',
	game: true,
	args: { extra: { kind: 'number', optional: true } },
	run: (input, { extra }) => {
		const at = gameOf(input);
		return minionsLeft(at.game, at.characters, (extra as number | undefined) ?? 0);
	}
};
