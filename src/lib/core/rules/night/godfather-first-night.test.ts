/**
 * Cattle Rustler, first night: "You start knowing which Outsiders are in play"; the Storyteller
 * shows the character tokens of every Outsider in play
 * (Cattle Rustler). Each scenario paraphrases the pages it
 * encodes:
 * - Drunk: the Drunk is an Outsider though shown a
 *   Townsfolk token;
 * - Glossary: dead players' characters are in play; a
 *   drunk or poisoned player may be given false information; registering changes what
 *   detecting abilities learn;
 * - Loner: may register as a Minion or Demon;
 * - Peeping Tom: may register as a Townsfolk or Outsider.
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import { castGame, testCharacters as characters } from '#lib/core/model/fixtures.test-support.ts';
import { answerOptions, nightAnswer } from '#lib/core/rules/night/info/answers.ts';
import { nightStepInfo } from '#lib/core/rules/night/info/steps.ts';

type Step = (seats: string[]) => Command;

/** The Cattle Rustler's first-night answer; the Cattle Rustler sits at `at`. */
function firstNight(cast: string[], at: number, ...steps: Step[]) {
	const { session, seats } = castGame(cast, ...steps);
	const a = nightAnswer(session.game, seats[at], 'cattlerustler', characters, undefined, 'first');
	if (a?.kind !== 'characters') throw new Error(`no characters answer: ${a?.kind}`);
	return { a, seats, game: session.game };
}

const remind =
	(at: number, characterId: string, label: string): Step =>
	(s) => ({ type: 'AddReminder', seatId: s[at], reminder: { characterId, label } });

describe('Cattle Rustler first night: the Outsiders in play', () => {
	it('lists every Outsider character in play, once each, and who holds them', () => {
		const { a, seats } = firstNight(
			['cardcounter', 'hiredhand', 'folkhero', 'cattlerustler', 'outlaw'],
			3
		);
		expect(a).toMatchObject({ kind: 'characters', value: ['hiredhand', 'folkhero'] });
		expect(a.because).toEqual([seats[1], seats[2]]);
		expect(a.unreliable).toBeUndefined();
		expect(a.possible).toBeUndefined();
	});

	it('shows the Drunk, whose token is a Townsfolk, as the Drunk', () => {
		const { a, seats } = firstNight(
			['barkeep', 'folkhero', 'cattlerustler', 'outlaw', 'cardcounter'],
			2,
			remind(0, 'impostor', 'Is The Impostor')
		);
		expect(a.value).toEqual(['impostor', 'folkhero']);
		expect(a.because).toEqual([seats[0], seats[1]]);
	});

	it('keeps an Outsider whose player is poisoned, or dead', () => {
		const { a } = firstNight(
			['hiredhand', 'folkhero', 'apothecary', 'cattlerustler', 'outlaw'],
			3,
			remind(0, 'apothecary', 'Poisoned'),
			(s) => ({ type: 'SetDead', seatId: s[1], dead: true, cause: 'demon' })
		);
		expect(a.value).toEqual(['hiredhand', 'folkhero']);
	});

	it('is no characters when no Outsider is in play', () => {
		const { a } = firstNight(
			['cardcounter', 'pianoplayer', 'cattlerustler', 'outlaw', 'deputy'],
			2
		);
		expect(a).toMatchObject({ kind: 'characters', value: [], because: [] });
		expect(a.more).toBeUndefined();
	});

	it('allows leaving out a Loner, who may register as a Minion', () => {
		const { a, seats } = firstNight(
			['loner', 'folkhero', 'cattlerustler', 'outlaw', 'cardcounter'],
			2
		);
		expect(a.value).toEqual(['loner', 'folkhero']);
		expect(a.possible).toEqual([
			{ kind: 'characters', type: 'outsider', value: ['loner', 'folkhero'] },
			{ kind: 'characters', type: 'outsider', value: ['folkhero'] }
		]);
		expect(a.misregister).toEqual([seats[0]]);
	});

	it('allows one more Outsider for a Peeping Tom, who may register as one', () => {
		const { a, seats } = firstNight(
			['hiredhand', 'peepingtom', 'cattlerustler', 'outlaw', 'cardcounter'],
			2
		);
		expect(a.value).toEqual(['hiredhand']);
		expect(a.possible).toEqual([
			{ kind: 'characters', type: 'outsider', value: ['hiredhand'] },
			{
				kind: 'characters',
				type: 'outsider',
				value: ['hiredhand'],
				more: { count: 1, type: 'outsider' }
			}
		]);
		expect(a.misregister).toEqual([seats[1]]);
	});

	it('offers the true Outsiders, then any other, when the Cattle Rustler is poisoned', () => {
		const { a, game } = firstNight(
			['hiredhand', 'apothecary', 'cattlerustler', 'outlaw', 'cardcounter'],
			2,
			remind(2, 'apothecary', 'Poisoned')
		);
		expect(a.unreliable).toBe('poisoned');
		expect(a.value).toEqual(['hiredhand']);
		const truth = { kind: 'characters', type: 'outsider', value: ['hiredhand'] };
		expect(answerOptions(game, a, characters)).toEqual([
			{ reason: 'true', value: truth },
			{ reason: 'unreliable', value: truth, anyOther: true }
		]);
	});

	it('asks whether an Outsider died today on other nights', () => {
		const { session, seats } = castGame([
			'cardcounter',
			'hiredhand',
			'cattlerustler',
			'outlaw',
			'deputy'
		]);
		const g = session.game;
		expect(
			nightAnswer(g, seats[2], 'cattlerustler', characters, { died: [] }, 'other')
		).toMatchObject({
			kind: 'none'
		});
		expect(nightAnswer(g, seats[2], 'cattlerustler', characters, { died: [] })).toMatchObject({
			kind: 'none'
		});
	});

	it("is the first night step's answer", () => {
		const { game } = firstNight(
			['cardcounter', 'hiredhand', 'cattlerustler', 'outlaw', 'deputy'],
			2
		);
		const cattlerustler = characters.get('cattlerustler')!;
		const info = nightStepInfo(game, cattlerustler, characters, undefined, undefined, 'first');
		expect(info).toMatchObject({
			kind: 'answer',
			answers: [{ kind: 'characters', value: ['hiredhand'] }]
		});
	});
});
