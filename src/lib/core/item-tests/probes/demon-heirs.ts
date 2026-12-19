import { demonHeirs } from '#lib/core/rules/abilities/reincarnation.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'demonHeirs',
	about:
		'The seats that may become the Demon when the Demon at `seat` is reborn by `via`; [] when none.',
	game: true,
	args: { seat: { kind: 'seat' }, via: { kind: 'character' } },
	run: (input, { seat, via }) => {
		const at = gameOf(input);
		return demonHeirs(at.game, seat as string, via as string, at.characters);
	}
};
