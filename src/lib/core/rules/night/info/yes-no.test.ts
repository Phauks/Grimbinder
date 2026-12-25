/**
 * "Yes or no" answers for the two players chosen. Each scenario paraphrases the wiki pages
 * it encodes:
 * - Card Reader: yes when either chosen player is
 *   the Demon or the red herring; the Card Reader may choose themselves;
 * - Matchmaker: yes when both chosen players share an
 *   alignment;
 * - Loner: may register as the Demon;
 * - Drunk: any information may be given;
 * - Liar King: a Townsfolk's information must be false.
 */
import { describe, expect, it } from 'vitest';
import { castGame, testCharacters as characters } from '#lib/core/model/fixtures.test-support.ts';
import type { CastStep } from '#lib/core/model/fixtures.test-support.ts';
import { infoPicker } from './picker.ts';
import { yesNoAnswers, yesNoSeats } from './yes-no.ts';

function pickerFor(cast: string[], character: string, ...steps: CastStep[]) {
	const { game, seats } = castGame(cast, ...steps);
	return { game, seats, picker: infoPicker(game, seats[0], character, characters)! };
}

describe('yesNoAnswers', () => {
	it('answers yes for a pair holding the Demon, no otherwise', () => {
		const { game, seats, picker } = pickerFor(
			['cardreader', 'cardcounter', 'outlaw', 'deputy', 'apothecary'],
			'cardreader'
		);
		expect(yesNoAnswers(game, picker, [seats[1], seats[2]])).toEqual([
			{ yes: true, reason: 'true' }
		]);
		expect(yesNoAnswers(game, picker, [seats[1], seats[3]])).toEqual([
			{ yes: false, reason: 'true' }
		]);
	});

	it('answers yes for the red herring', () => {
		const { game, seats, picker } = pickerFor(
			['cardreader', 'cardcounter', 'outlaw', 'deputy', 'apothecary'],
			'cardreader',
			(s) => ({
				type: 'AddReminder',
				seatId: s[3],
				reminder: { characterId: 'cardreader', label: 'Red Herring' }
			})
		);
		expect(yesNoAnswers(game, picker, [seats[1], seats[3]])).toEqual([
			{ yes: true, reason: 'true' }
		]);
	});

	it('lets the Card Reader choose themselves; the Matchmaker chooses others', () => {
		const ft = pickerFor(['cardreader', 'cardcounter', 'outlaw'], 'cardreader');
		expect(yesNoSeats(ft.game, ft.picker)).toEqual(ft.seats);
		const sm = pickerFor(['matchmaker', 'cardcounter', 'outlaw'], 'matchmaker');
		expect(yesNoSeats(sm.game, sm.picker)).toEqual(sm.seats.slice(1));
	});

	it('adds yes for a Loner who may register as the Demon', () => {
		const { game, seats, picker } = pickerFor(
			['cardreader', 'loner', 'outlaw', 'deputy', 'apothecary'],
			'cardreader'
		);
		expect(yesNoAnswers(game, picker, [seats[1], seats[3]])).toEqual([
			{ yes: false, reason: 'true' },
			{ yes: true, reason: 'registers', registered: [seats[1]] }
		]);
	});

	it('allows either answer for a drunk Matchmaker, the true one first', () => {
		const { game, seats, picker } = pickerFor(
			['matchmaker', 'cardcounter', 'outlaw', 'deputy', 'apothecary'],
			'matchmaker',
			(s) => ({
				type: 'AddReminder',
				seatId: s[0],
				reminder: { characterId: 'impostor', label: 'Is The Impostor' }
			})
		);
		expect(yesNoAnswers(game, picker, [seats[1], seats[3]])).toEqual([
			{ yes: true, reason: 'true' },
			{ yes: false, reason: 'unreliable' }
		]);
	});

	it('gives only the false answer under the Liar King', () => {
		const { game, seats, picker } = pickerFor(
			['matchmaker', 'cardcounter', 'liarking', 'deputy', 'hexer'],
			'matchmaker'
		);
		expect(yesNoAnswers(game, picker, [seats[1], seats[3]])).toEqual([
			{ yes: false, reason: 'false-info' }
		]);
	});

	// Trevor (2026-11-19): an evil Card Reader who is neither drunk nor poisoned still gets
	// true information. Glossary
	it('gives only the true answer to a sober, healthy evil Card Reader', () => {
		const { game, seats, picker } = pickerFor(
			['cardreader', 'cardcounter', 'outlaw', 'deputy', 'apothecary'],
			'cardreader',
			(s) => ({ type: 'SetAlignment', seatId: s[0], alignment: 'evil' })
		);
		expect(yesNoAnswers(game, picker, [seats[1], seats[3]])).toEqual([
			{ yes: false, reason: 'true' }
		]);
	});

	// Crossed Wire: the Crossed Wire's may-be-false covers good
	// players only.
	it('leaves an evil Card Reader out of the Crossed Wire', () => {
		const evil = pickerFor(
			['cardreader', 'cardcounter', 'outlaw', 'deputy', 'apothecary'],
			'cardreader',
			{ type: 'AddRuleCharacter', characterId: 'crossedwire' },
			(s) => ({ type: 'SetAlignment', seatId: s[0], alignment: 'evil' })
		);
		expect(yesNoAnswers(evil.game, evil.picker, [evil.seats[1], evil.seats[3]])).toEqual([
			{ yes: false, reason: 'true' }
		]);
		const good = pickerFor(
			['cardreader', 'cardcounter', 'outlaw', 'deputy', 'apothecary'],
			'cardreader',
			{
				type: 'AddRuleCharacter',
				characterId: 'crossedwire'
			}
		);
		expect(yesNoAnswers(good.game, good.picker, [good.seats[1], good.seats[3]])).toEqual([
			{ yes: false, reason: 'true' },
			{ yes: true, reason: 'unreliable' }
		]);
	});

	it('waits until both players are chosen', () => {
		const { game, seats, picker } = pickerFor(
			['matchmaker', 'cardcounter', 'outlaw'],
			'matchmaker'
		);
		expect(yesNoAnswers(game, picker, [seats[1]])).toEqual([]);
	});
});
