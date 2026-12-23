import { describe, expect, it } from 'vitest';
import { DEFAULT_BOARD_LOOKS, parseBoardLooks } from './board-looks.svelte.ts';

describe('board looks', () => {
	it('keeps valid values and drops the rest', () => {
		expect(parseBoardLooks(null)).toEqual(DEFAULT_BOARD_LOOKS);
		expect(
			parseBoardLooks({
				vignette: false,
				vignetteStrength: 3,
				logo: false,
				logoOpacity: 0,
				// The Fabled and Loric are always in the corner now (Trevor, 2026-10-30).
				rulesAt: 'middle',
				// Always a Fabled stack and a Loric stack now (Trevor, 2026-10-31).
				rulesGrouped: true,
				nameSize: 9,
				nameOffset: 1,
				// Reminders are always held by their seat now (Trevor, 2026-10-31).
				reminders: 'free',
				usedGhostVote: 'struck',
				clock: 'url(x)',
				reminderLines: 'away',
				abilityLook: 'vanilla',
				truthLook: 'grimbinder',
				// Frames are each player's own laurel now, with no board default (Trevor, 2026-10-27).
				defaultFrame: 'laurel',
				// Holding a token only moves it now (Trevor, 2026-10-26).
				holdLights: 'seat',
				holdMoves: true,
				// Every reminder is always on the board now (Trevor, 2026-10-23).
				reminderStacks: true,
				// A dragged reminder no longer names its source (Trevor, 2026-10-24).
				dragSource: 'bank',
				// The script's name is only in the lower left corner now (Trevor, 2026-10-18).
				titleAt: 'corner'
			})
		).toEqual({
			vignette: false,
			vignetteStrength: 1,
			logo: false,
			logoOpacity: 0.05,
			nameSize: 1.6,
			nameOffset: 0.3,
			usedGhostVote: 'struck',
			// Only a clock's id.
			clock: '',
			reminderLines: 'away',
			abilityLook: 'vanilla',
			// The small-token look of earlier builds (2026-10-31) is "What they believe" now.
			bigToken: 'believed'
		});
		expect(
			parseBoardLooks({
				vignetteStrength: 'x',
				logoOpacity: 'x',
				rulesAt: 'top',
				nameSize: 'big',
				nameOffset: -1,
				reminders: 'x',
				usedGhostVote: 'x',
				reminderLines: 'x',
				abilityLook: 'x',
				truthLook: 'x',
				defaultFrame: 'gilded',
				dragSource: 'x',
				holdLights: 'x',
				holdMoves: 'yes',
				reminderStacks: 'yes',
				titleAt: 'x'
			})
		).toEqual(DEFAULT_BOARD_LOOKS);
		expect(parseBoardLooks({ rulesAt: 'corner' })).toEqual(DEFAULT_BOARD_LOOKS);
	});

	it('defaults the big token to who a player really is (Trevor, 2026-11-03)', () => {
		expect(DEFAULT_BOARD_LOOKS.bigToken).toBe('truth');
		// The old default, Vanilla "Is The …" reminders, takes the new default.
		expect(parseBoardLooks({ truthLook: 'vanilla' }).bigToken).toBe('truth');
		expect(parseBoardLooks({ bigToken: 'reminders' }).bigToken).toBe('reminders');
		expect(parseBoardLooks({ bigToken: 'x' }).bigToken).toBe('truth');
	});
});
