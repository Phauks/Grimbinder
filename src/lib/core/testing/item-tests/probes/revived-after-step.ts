import { revivedAfterStep } from '#lib/core/rules/night/revived-tonight.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'revivedAfterStep',
	about:
		'Whether `seatId`, among `revivedTonight`, was revived by an ability whose step comes after `stepId` in `order` (step ids), so they do not wake for it.',
	game: true,
	args: {
		seatId: { kind: 'seat' },
		stepId: { kind: 'text' },
		order: { kind: 'any' },
		revivedTonight: { kind: 'seats' }
	},
	run: (input, { seatId, stepId, order, revivedTonight }) => {
		const at = gameOf(input);
		return revivedAfterStep(
			at.game,
			seatId as string,
			stepId as string,
			order as string[],
			at.characters,
			new Set(revivedTonight as string[])
		);
	}
};
