import { revivedSinceNewDay } from '#lib/core/rules/night/night-numbers.ts';
import { sheetWithOwnPlaces } from '#lib/core/rules/night/night-order.ts';
import { revivedAfterStep } from '#lib/core/rules/night/revived-tonight.ts';
import { gameOf, type Probe } from './probe.ts';

export const probe: Probe = {
	id: 'revivedAfterStep',
	about:
		"Whether `seatId`, revived since dawn, was revived by an ability whose step comes after `stepId` in the `night`'s order (the night sheet with each character's own place), so they do not wake for it.",
	game: true,
	args: {
		seatId: { kind: 'seat' },
		stepId: { kind: 'text' },
		night: { kind: 'choice', of: ['first', 'other'] }
	},
	run: (input, { seatId, stepId, night }) => {
		const at = gameOf(input);
		const sheet = input.data.nightSheet[night === 'first' ? 'firstNight' : 'otherNight'];
		const order = sheetWithOwnPlaces(sheet, night as 'first' | 'other', input.data.characters);
		const revived = revivedSinceNewDay(at.session.log.entries.flatMap((e) => e.events));
		return revivedAfterStep(
			at.game,
			seatId as string,
			stepId as string,
			order,
			at.characters,
			revived
		);
	}
};
