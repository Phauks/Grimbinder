import { extraEvilPlayers } from '#lib/core/rules/setup/extra-evil.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'extraEvilPlayers',
	about:
		'How many more evil players there are than the setup dealt (the Spirit of Ivory counts them); with `turning`, as if that seat turned evil.',
	game: true,
	args: { turning: { kind: 'seat', optional: true } },
	run: (input, { turning }) => {
		const at = gameOf(input);
		return extraEvilPlayers(at.game, at.characters, turning as string | undefined);
	}
};
