import { describe, expect, it } from 'vitest';
import { MAX_MOVES, movesBetween, withMoves, type VoiceMove } from './room-voice-moves.ts';
import {
	allToTown,
	closeRoom,
	moveTo,
	newVoiceState,
	openRoom,
	TOWN,
	type VoiceMember
} from './room-voice.ts';

const members: VoiceMember[] = [
	{ memberId: 'ann', seated: true },
	{ memberId: 'bob', seated: true }
];

describe('who went where', () => {
	it('records each person who changed room, by room name', () => {
		const start = openRoom(openRoom(newVoiceState(), 'lib', 'Library'), 'gar', 'Garden');
		const there = moveTo(start, members, 'ann', 'lib');
		expect(movesBetween(start, there, 5, 'self')).toEqual([
			{ who: 'ann', from: TOWN, to: 'Library', at: 5, by: 'self' }
		]);
		const both = moveTo(moveTo(there, members, 'ann', 'gar', true), members, 'bob', 'gar', true);
		expect(
			movesBetween(there, both, 9, 'storyteller').map((m) => `${m.who} ${m.from} ${m.to}`)
		).toEqual(['ann Library Garden', `bob ${TOWN} Garden`]);
	});

	it('a closed room and Everyone to Town record their people going back to Town', () => {
		const start = moveTo(openRoom(newVoiceState(), 'lib', 'Library'), members, 'bob', 'lib');
		expect(movesBetween(start, closeRoom(start, 'lib'), 1, 'storyteller')).toEqual([
			{ who: 'bob', from: 'Library', to: TOWN, at: 1, by: 'storyteller' }
		]);
		expect(movesBetween(start, allToTown(start), 1, 'storyteller')).toHaveLength(1);
		expect(movesBetween(start, start, 1, 'self')).toEqual([]);
	});

	it('keeps only the latest moves', () => {
		const move: VoiceMove = { who: 'ann', from: TOWN, to: 'Library', at: 0, by: 'self' };
		const full = Array.from({ length: MAX_MOVES }, (_, at) => ({ ...move, at }));
		const next = withMoves(full, [{ ...move, at: MAX_MOVES }]);
		expect(next).toHaveLength(MAX_MOVES);
		expect(next[0].at).toBe(1);
		expect(next.at(-1)?.at).toBe(MAX_MOVES);
	});
});
