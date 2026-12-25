/**
 * The answers a Storyteller may give a player whose ability doesn't work. Each scenario
 * paraphrases the wiki:
 * - Apothecary: a poisoned player may be given any
 *   information, true or false.
 * - Liar King: Townsfolk information must be false.
 * - Gravedigger, /Coroner, /Poll Watcher
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import {
	newGame,
	run,
	testCharacters as characters
} from '#lib/core/model/fixtures.test-support.ts';
import { answerOptions, nightAnswer } from './answers.ts';

const names = ['Ana', 'Ben', 'Cat', 'Dev', 'Eve', 'Fay', 'Gus', 'Hal'];

function game(cast: string[], ...extra: ((seats: string[]) => Command)[]) {
	const { session, ctx, seats } = newGame(names.slice(0, cast.length));
	const s = run(
		session,
		ctx,
		...cast.map((characterId, i): Command => ({
			type: 'AssignCharacter',
			seatId: seats[i],
			characterId
		})),
		...extra.map((f) => f(seats))
	);
	return { game: s.game, seats };
}

const poison = (i: number) => (s: string[]) =>
	({
		type: 'AddReminder',
		seatId: s[i],
		reminder: { characterId: 'apothecary', label: 'Poisoned' }
	}) as const;

function options(cast: string[], seat: number, ...extra: ((seats: string[]) => Command)[]) {
	const { game: g, seats } = game(cast, ...extra);
	const a = nightAnswer(g, seats[seat], cast[seat], characters);
	if (!a) throw new Error(`no night answer for ${cast[seat]}`);
	return answerOptions(g, a, characters);
}

describe('answer options', () => {
	const gravedigger = ['gravedigger', 'apothecary', 'outlaw', 'cardcounter', 'pianoplayer'];
	const dead = (i: number) => (s: string[]) =>
		({ type: 'SetDead', seatId: s[i], dead: true }) as const;

	it('offers nothing beyond the truth while the ability works', () => {
		expect(options(gravedigger, 0, dead(3))).toEqual([]);
	});

	it('a poisoned Gravedigger may be given any count up to the dead players, the true one first', () => {
		const got = options(gravedigger, 0, dead(3), dead(4), poison(0));
		expect(got.map((o) => [o.reason, o.value])).toEqual([
			['true', { kind: 'number', value: 0 }],
			['unreliable', { kind: 'number', value: 1 }],
			['unreliable', { kind: 'number', value: 2 }]
		]);
	});

	it('a poisoned Coroner may be shown any other character, picked on a blank card', () => {
		const got = options(
			['coroner', 'apothecary', 'outlaw', 'cardcounter', 'gunfighter'],
			0,
			(s) => ({ type: 'Execute', seatId: s[4] }),
			poison(0)
		);
		expect(got[0]).toEqual({ reason: 'true', value: { kind: 'character', value: 'gunfighter' } });
		expect(got[1]).toEqual({
			reason: 'unreliable',
			value: { kind: 'character', value: 'gunfighter' },
			anyOther: true
		});
	});

	it('a poisoned Poll Watcher may hear the other answer', () => {
		const got = options(
			['pollwatcher', 'apothecary', 'outlaw', 'cardcounter', 'gunfighter'],
			0,
			() => ({ type: 'SetDayMark', mark: 'demon-voted', value: true }),
			poison(0)
		);
		expect(got.map((o) => [o.reason, o.value])).toEqual([
			['true', { kind: 'yes-no', value: true }],
			['unreliable', { kind: 'yes-no', value: false }]
		]);
	});

	it('under the Liar King the true answer is not valid and only false ones are offered', () => {
		const got = options(
			['pollwatcher', 'liarking', 'cardcounter', 'gunfighter', 'pianoplayer'],
			0,
			() => ({
				type: 'SetDayMark',
				mark: 'demon-voted',
				value: false
			})
		);
		expect(got.map((o) => [o.reason, o.value])).toEqual([
			['invalid', { kind: 'yes-no', value: false }],
			['false-info', { kind: 'yes-no', value: true }]
		]);
	});

	it('offers nothing when there is nothing to give', () => {
		expect(
			options(['coroner', 'apothecary', 'outlaw', 'cardcounter', 'gunfighter'], 0, poison(0))
		).toEqual([]);
	});
});
