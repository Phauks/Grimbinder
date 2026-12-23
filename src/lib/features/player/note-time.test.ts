import { describe, expect, it } from 'vitest';
import { readNoteTime, stageOf } from './note-time.ts';

describe('when a player wrote a note', () => {
	it('puts Town in its day, and has no stage outside a game', () => {
		expect(stageOf({ kind: 'town', number: 2 })).toEqual({ kind: 'day', number: 2 });
		expect(stageOf({ kind: 'night', number: 1 })).toEqual({ kind: 'night', number: 1 });
		expect(stageOf({ kind: 'setup' })).toEqual({ kind: 'setup' });
		expect(stageOf(undefined)).toBeUndefined();
	});

	it('reads a stored time and leaves out what isn’t one', () => {
		const time = { at: 5, stage: { kind: 'day', number: 3 } };
		expect(readNoteTime(time)).toEqual(time);
		expect(readNoteTime({ at: 'x', stage: { kind: 'dusk' } })).toEqual({});
	});
});
