/**
 * Who may nominate, as data (M9c):
 * - Presiding Officer: only the Storyteller nominates while the
 *   Presiding Officer's ability works (`nominating.by`).
 * - Battering Ram: the Battering Ram may nominate once in the whole game
 *   (`nominating.perGame`).
 * - Loyal Hound: when the Loyal Hound's amigo is nominated, the Loyal Hound
 *   may kill the nominator, as often as it happens (`onNominated.carrier`).
 */
import { testGameCharacters } from '#lib/core/testing/game-data.ts';
import { describe, expect, it } from 'vitest';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { rulesOf } from '#lib/core/data/rules-of.ts';
import { Issues } from '#lib/core/data/validate.ts';
import type { Command } from '#lib/core/engine/index.ts';
import { warned } from '#lib/core/model/fixtures.test-support.ts';
import { scenario, type Scenario, type SeatRef } from '#lib/core/testing/scenario.ts';
import {
	characterNominationPrompts,
	nominationMarks,
	nominationsLeftThisGame,
	storytellerNominates
} from './nominations.ts';

const parse = (raw: unknown, reminders = ['Amigo']) => {
	const issues = new Issues();
	return { rules: parseCharacterRules(raw, 'rules', issues, reminders), issues: issues.list };
};

/** The warnings recording a nomination now would give. */
const nominating = (s: Scenario, by: SeatRef, nominee: SeatRef): string[] =>
	warned(s.session, s.ctx, { type: 'Nominate', nominator: s.seat(by), nominee: s.seat(nominee) });

describe('the nominating part', () => {
	it('reads only the Storyteller nominating, or a limit per game', () => {
		expect(parse({ nominating: { by: 'storyteller' } }).rules).toEqual({
			nominating: { by: 'storyteller' }
		});
		expect(parse({ nominating: { perGame: 1 } }).rules).toEqual({ nominating: { perGame: 1 } });
	});

	it('rejects both at once, neither, an unknown nominator or a count under 1', () => {
		expect(parse({ nominating: { by: 'storyteller', perGame: 1 } }).issues).toHaveLength(1);
		expect(parse({ nominating: {} }).issues).toHaveLength(1);
		expect(parse({ nominating: { by: 'player' } }).issues).toHaveLength(1);
		expect(parse({ nominating: { perGame: 0 } }).issues).toHaveLength(1);
		expect(parse({ nominating: { perGame: 1.5 } }).issues).toHaveLength(1);
		expect(parse({ nominating: 'storyteller' }).issues).toHaveLength(1);
	});
});

describe('the onNominated part with a carrier', () => {
	it('reads a reminder carrier and the may-kill effect, with no nominator type', () => {
		const onNominated = { carrier: 'Amigo', effect: 'may-kill-nominator' };
		expect(parse({ onNominated })).toEqual({ rules: { onNominated }, issues: [] });
	});

	it('rejects a carrier that is not one of the character’s reminders', () => {
		const onNominated = { carrier: 'Friend', effect: 'may-kill-nominator' };
		expect(parse({ onNominated }).issues).toEqual([
			'rules.onNominated.carrier: not one of this character’s reminders'
		]);
	});
});

describe('Presiding Officer: only the Storyteller nominates', () => {
	it('warns on a nomination while the Presiding Officer’s ability works, and still records it', () => {
		const s = scenario(['presidingofficer', 'cardcounter', 'pianoplayer', 'outlaw']);
		expect(storytellerNominates(s.game, s.characters)).toEqual(['presidingofficer']);
		expect(nominating(s, 'cardcounter', 'outlaw')).toEqual(['storyteller-nominates']);
		expect(s.nominate('cardcounter', 'outlaw').game.today.entries).toHaveLength(1);
	});

	it('records the Storyteller’s own nominations, any number a day, each player once', () => {
		const s = scenario(['presidingofficer', 'cardcounter', 'pianoplayer', 'outlaw']);
		const byHost = (nominee: SeatRef): Command => ({ type: 'Nominate', nominee: s.seat(nominee) });
		expect(warned(s.session, s.ctx, byHost('outlaw'))).toEqual([]);
		const two = s.do(() => byHost('outlaw')).do(() => byHost('cardcounter'));
		expect(two.game.today.entries).toMatchObject([
			{ kind: 'nomination', nominee: s.seat('outlaw') },
			{ kind: 'nomination', nominee: s.seat('cardcounter') }
		]);
		expect(two.game.today.entries[0]).not.toHaveProperty('nominator');
		expect(warned(two.session, s.ctx, byHost('outlaw'))).toEqual(['already-nominee']);
	});

	it('takes the nominating mark off every seat, as only being nominated is left', () => {
		const s = scenario(['presidingofficer', 'cardcounter', 'pianoplayer', 'outlaw']);
		const marks = nominationMarks(s.game, s.characters);
		expect(marks(s.seat('cardcounter'))).toEqual({ made: undefined, received: false });
	});

	it('sets off nothing that needs a player to have nominated', () => {
		const s = scenario(['presidingofficer', 'newlywed', 'cardcounter', 'outlaw']);
		const pair = { nominee: s.seat('newlywed') };
		expect(characterNominationPrompts(s.game, pair, s.characters)).toEqual([]);
	});

	it('does not warn once the Presiding Officer is dead or poisoned', () => {
		const s = scenario(['presidingofficer', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary']);
		expect(nominating(s.dies('presidingofficer', 'execution'), 'cardcounter', 'outlaw')).toEqual(
			[]
		);
		expect(nominating(s.poisoned('presidingofficer'), 'cardcounter', 'outlaw')).toEqual([]);
		expect(storytellerNominates(s.poisoned('presidingofficer').game, s.characters)).toEqual([]);
	});

	it('does not warn without a Presiding Officer', () => {
		expect(
			nominating(scenario(['cardcounter', 'pianoplayer', 'outlaw']), 'cardcounter', 'outlaw')
		).toEqual([]);
	});
});

describe('Battering Ram: may only nominate once per game', () => {
	it('keeps its day ability use (the nominated player dies unless the Demon)', () => {
		expect(rulesOf('batteringram', testGameCharacters())).toMatchObject({
			nominating: { perGame: 1 },
			dayUse: { who: 'nominated', kills: true, spentToken: 'May Not Nominate' }
		});
	});

	it('warns on a second nomination, on the same day or a later one', () => {
		const s = scenario(['batteringram', 'cardcounter', 'pianoplayer', 'outlaw']);
		expect(nominationsLeftThisGame(s.game, s.seat('batteringram'), s.characters)).toEqual({
			characterId: 'batteringram',
			left: 1
		});
		expect(nominating(s, 'batteringram', 'cardcounter')).toEqual([]);
		const once = s.nominate('batteringram', 'cardcounter');
		expect(nominationsLeftThisGame(once.game, s.seat('batteringram'), s.characters)?.left).toBe(0);
		expect(nominating(once.newDay(), 'batteringram', 'outlaw')).toEqual(['nominated-this-game']);
	});

	it('counts its May Not Nominate reminder as the nomination made', () => {
		const s = scenario(['batteringram', 'cardcounter', 'outlaw']).reminder(
			'batteringram',
			'batteringram',
			'May Not Nominate'
		);
		expect(nominating(s, 'batteringram', 'outlaw')).toEqual(['nominated-this-game']);
	});

	it('does not count the nomination being changed', () => {
		const s = scenario(['batteringram', 'cardcounter', 'pianoplayer', 'outlaw'])
			.nominate('batteringram', 'cardcounter')
			.reminder('batteringram', 'batteringram', 'May Not Nominate');
		const entry = s.game.today.entries[0];
		const edit: Command = {
			type: 'EditNomination',
			entryId: entry.entryId,
			nominator: s.seat('batteringram'),
			nominee: s.seat('pianoplayer')
		};
		expect(warned(s.session, s.ctx, edit)).toEqual([]);
	});

	it('sets no limit while the Battering Ram is drunk, or for other players', () => {
		const s = scenario(['batteringram', 'cardcounter', 'outlaw']).nominate(
			'batteringram',
			'cardcounter'
		);
		expect(
			nominationsLeftThisGame(s.drunk('batteringram').game, s.seat('batteringram'), s.characters)
		).toBe(undefined);
		expect(nominationsLeftThisGame(s.game, s.seat('cardcounter'), s.characters)).toBe(undefined);
	});
});

describe('Loyal Hound: may kill whoever nominates its amigo', () => {
	const amigo = () =>
		scenario(['loyalhound', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary']).reminder(
			'cardcounter',
			'loyalhound',
			'Amigo'
		);
	const prompts = (s: Scenario, by: SeatRef, nominee: SeatRef) =>
		characterNominationPrompts(
			s.game,
			{ nominator: s.seat(by), nominee: s.seat(nominee) },
			s.characters
		);

	it('offers the kill when the amigo is nominated, by any player', () => {
		const s = amigo();
		expect(prompts(s, 'outlaw', 'cardcounter')).toEqual([
			{
				kind: 'may-kill-nominator',
				characterId: 'loyalhound',
				nominator: s.seat('outlaw'),
				nominee: s.seat('cardcounter')
			}
		]);
		expect(prompts(s, 'pianoplayer', 'cardcounter')).toHaveLength(1);
	});

	it('offers it again on a later day: the ability has no limit', () => {
		const s = amigo().nominate('outlaw', 'cardcounter').newDay();
		expect(prompts(s, 'pianoplayer', 'cardcounter')).toHaveLength(1);
	});

	it('offers nothing for another nominee, or while the Loyal Hound is poisoned', () => {
		const s = amigo();
		expect(prompts(s, 'cardcounter', 'pianoplayer')).toEqual([]);
		expect(prompts(s.poisoned('loyalhound'), 'outlaw', 'cardcounter')).toEqual([]);
	});
});
