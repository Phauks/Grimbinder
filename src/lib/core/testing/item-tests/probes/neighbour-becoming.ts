import { neighbourBecoming } from '#lib/core/rules/jinxes/jinxes.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'neighbourBecoming',
	about:
		'What `changer` creating `created` in `seatId` asks of its neighbours, by a jinx: { type, fits, becomes? }, or null.',
	game: true,
	args: {
		changer: { kind: 'character' },
		created: { kind: 'character' },
		seatId: { kind: 'seat' }
	},
	run: (input, { changer, created, seatId }) => {
		const at = gameOf(input);
		return neighbourBecoming(
			at.game,
			changer as string,
			created as string,
			seatId as string,
			at.characters
		);
	}
};
