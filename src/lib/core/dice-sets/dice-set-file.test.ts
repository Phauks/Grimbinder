import { describe, expect, it } from 'vitest';
import { checkSharedFile } from '#lib/core/modes/shared-file.ts';
import { NO_GAME_DATA } from '#lib/core/data/game-data.ts';
import { readDiceSetFile, type DiceSetFile } from './dice-set-file.ts';

/** One white pixel. */
const PICTURE =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';
const SET: DiceSetFile = {
	...({ kind: 'dice-set', format: 1, id: 'bone-and-gold', name: 'Bone and gold' } as const),
	...({ look: 'ivory', colour: '#efe2c4', numbers: '#8a6a1c' } as const),
	sides: { 6: [null, null, null, null, null, { picture: PICTURE, whole: true }] }
};
const problem = (change: object) => {
	const read = readDiceSetFile({ ...SET, ...change });
	return read.ok ? undefined : [read.problem, read.where];
};

describe('a dice set file', () => {
	it('reads back as it was written, from the Workshop too', () => {
		const text = JSON.parse(JSON.stringify(SET));
		expect(readDiceSetFile(text)).toEqual({ ok: true, set: SET });
		expect(checkSharedFile('dice-set', text, NO_GAME_DATA)).toEqual({ ok: true, file: SET });
	});

	it('needs only a name and what its dice are made of, and leaves out what it does not know', () => {
		const { kind, format, id, name, look } = SET;
		const least = { kind, format, id, name, look };
		expect(readDiceSetFile({ ...least, glitter: true })).toEqual({ ok: true, set: least });
		// A die this build has none of, and one with no picture on any side.
		const sides = { 30: ['x'], 4: [null, null, null, null] };
		expect(readDiceSetFile({ ...least, sides })).toEqual({ ok: true, set: least });
	});

	it('says what is wrong with one it refuses', () => {
		expect(readDiceSetFile({ kind: 'theme' })).toEqual({ ok: false, problem: 'not-dice' });
		expect(problem({ format: 2 })).toEqual(['other-format', undefined]);
		expect(problem({ id: 'No spaces' })).toEqual(['no-id', undefined]);
		expect(problem({ name: ' ' })).toEqual(['no-name', undefined]);
		expect(problem({ look: 'cheese' })).toEqual(['bad-look', 'look']);
		expect(problem({ numbers: 'gold' })).toEqual(['bad-color', 'numbers']);
		expect(problem({ sides: { 6: [null] } })).toEqual(['bad-sides', 'sides.6']);
		// A picture held in the file only: a link would tell its site who looks.
		const linked = [{ picture: 'https://x.test/1.png' }, null, null, null, null, null];
		expect(problem({ sides: { 6: linked } })).toEqual(['bad-picture', 'sides.6[0]']);
	});
});
