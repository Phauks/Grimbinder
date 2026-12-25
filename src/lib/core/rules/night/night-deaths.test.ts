/**
 * Night deaths from a character's own ability. Each scenario paraphrases a wiki page:
 * - Card Sharp
 * - Trick Rider
 * - Coyote
 * - Godparent
 * - Glossary (drunk or poisoned: no ability)
 * - Loner, /Peeping Tom (registration is the Storyteller's call)
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import {
	castGame,
	newGame,
	run,
	testCharacters as characters,
	testContext
} from '#lib/core/model/fixtures.test-support.ts';
import { parseCharacter } from '#lib/core/data/parse.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { deathCheck, deathVerdict } from './night-deaths.ts';
import { withNightInfo } from '#lib/core/rules/night/info/steps.ts';
import { nightOrder } from './night-order.ts';

const add =
	(i: number, characterId: string, label: string) =>
	(s: string[]): Command => ({
		type: 'AddReminder',
		seatId: s[i],
		reminder: { characterId, label }
	});
const dead =
	(i: number, cause?: string) =>
	(s: string[]): Command => ({
		type: 'SetDead',
		seatId: s[i],
		dead: true,
		...(cause ? { cause } : {})
	});

describe('Card Sharp', () => {
	const cast = ['cardsharp', 'cardcounter', 'outlaw', 'apothecary', 'loner'];

	it('a right guess kills nobody; a wrong guess kills the Card Sharp', () => {
		const { game: g, seats } = castGame(cast);
		expect(
			deathVerdict(
				g,
				seats[0],
				'cardsharp',
				{ seatId: seats[2], characterId: 'outlaw' },
				characters
			)
		).toMatchObject({ kind: 'no-death' });
		expect(
			deathVerdict(
				g,
				seats[0],
				'cardsharp',
				{ seatId: seats[2], characterId: 'rattlesnake' },
				characters
			)
		).toEqual({ kind: 'dies', seatIds: [seats[0]], because: 'wrong-guess' });
	});

	it('guessing the Townsfolk a Drunk thinks they are is wrong', () => {
		const { game: g, seats } = castGame(cast, add(1, 'impostor', 'Is The Impostor'));
		expect(
			deathVerdict(
				g,
				seats[0],
				'cardsharp',
				{ seatId: seats[1], characterId: 'cardcounter' },
				characters
			)
		).toMatchObject({ kind: 'dies' });
	});

	it('a poisoned Card Sharp does not die, and that counts as abnormal', () => {
		const { game: g, seats } = castGame(cast, add(0, 'apothecary', 'Poisoned'));
		expect(
			deathVerdict(
				g,
				seats[0],
				'cardsharp',
				{ seatId: seats[2], characterId: 'rattlesnake' },
				characters
			)
		).toMatchObject({
			kind: 'no-death',
			abnormal: [{ reason: 'poisoned', characterId: 'apothecary', seatId: seats[3] }]
		});
	});

	it('asks when the target might register as the guessed character’s type', () => {
		const { game: g, seats } = castGame(cast);
		expect(
			deathVerdict(
				g,
				seats[0],
				'cardsharp',
				{ seatId: seats[4], characterId: 'outlaw' },
				characters
			)
		).toMatchObject({ kind: 'ask', ifYes: [seats[0]] });
		// The Loner cannot register as a Townsfolk.
		expect(
			deathVerdict(
				g,
				seats[0],
				'cardsharp',
				{ seatId: seats[4], characterId: 'cardcounter' },
				characters
			)
		).toMatchObject({ kind: 'dies' });
	});

	it('needs a player and a character', () => {
		const { game: g, seats } = castGame(cast);
		expect(deathVerdict(g, seats[0], 'cardsharp', { seatId: seats[1] }, characters)).toMatchObject({
			kind: 'choose'
		});
	});
});

describe('Trick Rider', () => {
	const cast = ['trickrider', 'cardcounter', 'outlaw', 'apothecary', 'riverboatcaptain'];

	it('dies when the chosen player is drunk or poisoned', () => {
		const { game: g, seats } = castGame(cast, add(1, 'apothecary', 'Poisoned'));
		expect(deathVerdict(g, seats[0], 'trickrider', { seatId: seats[1] }, characters)).toMatchObject(
			{
				kind: 'dies',
				seatIds: [seats[0]]
			}
		);
	});

	it('choosing the Drunk kills the Trick Rider', () => {
		const { game: g, seats } = castGame(cast, add(1, 'impostor', 'Is The Impostor'));
		expect(deathVerdict(g, seats[0], 'trickrider', { seatId: seats[1] }, characters)).toMatchObject(
			{
				kind: 'dies'
			}
		);
	});

	it('a sober, healthy choice kills nobody now (it may still become drunk tonight)', () => {
		const { game: g, seats } = castGame(cast);
		const verdict = deathVerdict(g, seats[0], 'trickrider', { seatId: seats[1] }, characters);
		expect(verdict).toMatchObject({ kind: 'no-death', because: 'chosen-healthy' });
	});

	it('a drunk Trick Rider does not die', () => {
		const { game: g, seats } = castGame(
			cast,
			add(0, 'riverboatcaptain', 'Drunk'),
			add(1, 'apothecary', 'Poisoned')
		);
		expect(deathVerdict(g, seats[0], 'trickrider', { seatId: seats[1] }, characters)).toMatchObject(
			{
				kind: 'no-death',
				abnormal: [{ reason: 'drunk', characterId: 'riverboatcaptain' }]
			}
		);
	});
});

describe('Coyote', () => {
	const cast = ['coyote', 'cardcounter', 'outlaw', 'apothecary', 'loner', 'deputy'];

	it('a good player dies and the Demon does not kill tonight', () => {
		const { game: g, seats } = castGame(cast);
		expect(deathVerdict(g, seats[0], 'coyote', { seatId: seats[1] }, characters)).toMatchObject({
			kind: 'dies',
			seatIds: [seats[1]],
			demonKills: false
		});
	});

	it('an evil player, or the Faux Paw player, is not killed', () => {
		const { game: g, seats } = castGame(cast, add(5, 'coyote', 'Faux Paw'));
		expect(deathVerdict(g, seats[0], 'coyote', { seatId: seats[3] }, characters)).toMatchObject({
			kind: 'no-death'
		});
		expect(deathVerdict(g, seats[0], 'coyote', { seatId: seats[5] }, characters)).toMatchObject({
			kind: 'no-death'
		});
	});

	it('asks for a Loner, who might register as evil', () => {
		const { game: g, seats } = castGame(cast);
		expect(deathVerdict(g, seats[0], 'coyote', { seatId: seats[4] }, characters)).toMatchObject({
			kind: 'ask',
			ifYes: [seats[4]],
			demonKills: false
		});
	});

	it('must choose an alive player', () => {
		const { game: g, seats } = castGame(cast, dead(1));
		expect(deathVerdict(g, seats[0], 'coyote', { seatId: seats[1] }, characters)).toMatchObject({
			kind: 'choose'
		});
	});
});

describe('Godparent', () => {
	const cast = ['godparent', 'cardcounter', 'outlaw', 'apothecary'];

	it('dies when the Demon killed the grandchild', () => {
		const { game: g, seats } = castGame(cast, add(1, 'godparent', 'Grandchild'), dead(1, 'outlaw'));
		expect(deathCheck(g, seats[0], 'godparent', characters)).toMatchObject({
			needs: 'none',
			verdict: { kind: 'dies', seatIds: [seats[0]] }
		});
	});

	it('lives when the grandchild was executed, and asks when the cause is unknown', () => {
		const executed = castGame(cast, add(1, 'godparent', 'Grandchild'), dead(1, 'execution'));
		expect(
			deathCheck(executed.game, executed.seats[0], 'godparent', characters)?.verdict
		).toMatchObject({ kind: 'no-death' });
		const unknown = castGame(cast, add(1, 'godparent', 'Grandchild'), dead(1));
		expect(
			deathCheck(unknown.game, unknown.seats[0], 'godparent', characters)?.verdict
		).toMatchObject({ kind: 'ask', ifYes: [unknown.seats[0]] });
	});

	it('a drunk Godparent lives (the wiki’s Riverboat Captain example)', () => {
		const { game: g, seats } = castGame(
			[...cast, 'riverboatcaptain'],
			add(1, 'godparent', 'Grandchild'),
			add(0, 'riverboatcaptain', 'Drunk'),
			dead(1, 'demon')
		);
		expect(deathCheck(g, seats[0], 'godparent', characters)?.verdict).toMatchObject({
			kind: 'no-death',
			abnormal: [{ reason: 'drunk' }]
		});
	});
});

describe('custom characters', () => {
	function custom(
		raw: Record<string, unknown>,
		cast: string[],
		...extra: ((s: string[]) => Command)[]
	) {
		const issues = new Issues();
		const character = parseCharacter(raw, '[0]', issues, { strict: false, scriptFields: true });
		expect(issues.list).toEqual([]);
		const all = new Map([...characters, [character!.id, character!]]);
		const { session, ctx, seats } = newGame(cast.length, { ctx: testContext({ characters: all }) });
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
		return { game: s.game, seats, all };
	}

	// A homebrew Townsfolk that guesses as the Card Sharp does
	// (Card Sharp).
	it('a wrong guess kills through their rules block', () => {
		const punter = {
			id: 'punter',
			name: 'Punter',
			team: 'townsfolk',
			ability: 'Each night, guess a player’s character: if wrong, you die.',
			reminders: ['Dead'],
			rules: { deathCheck: { kind: 'wrong-guess' } }
		};
		const { game: g, seats, all } = custom(punter, ['punter', 'cardcounter', 'outlaw']);
		expect(deathCheck(g, seats[0], 'punter', all)).toMatchObject({ needs: 'player-character' });
		expect(
			deathVerdict(g, seats[0], 'punter', { seatId: seats[1], characterId: 'pianoplayer' }, all)
		).toMatchObject({ kind: 'dies', seatIds: [seats[0]] });
	});

	// A homebrew Townsfolk tied to a marked player, as the Godparent is
	// (Godparent).
	it('dies with their marked player through their rules block', () => {
		const guardian = {
			id: 'guardian',
			name: 'Guardian',
			team: 'townsfolk',
			ability: 'If the Demon kills your ward, you die too.',
			reminders: ['Ward'],
			rules: { deathCheck: { kind: 'marked-killed-by-demon', token: 'Ward' } }
		};
		const {
			game: g,
			seats,
			all
		} = custom(
			guardian,
			['guardian', 'cardcounter', 'outlaw'],
			add(1, 'guardian', 'Ward'),
			dead(1, 'outlaw')
		);
		expect(deathCheck(g, seats[0], 'guardian', all)?.verdict).toMatchObject({
			kind: 'dies',
			seatIds: [seats[0]]
		});
	});
});

describe('night steps', () => {
	it('the Card Sharp’s step asks for a choice; the Godparent’s is worked out', () => {
		const data = testGameData();
		const { game: g, seats } = castGame(
			['cardsharp', 'godparent', 'cardcounter', 'outlaw', 'apothecary'],
			add(2, 'godparent', 'Grandchild'),
			dead(2, 'demon')
		);
		const inPlay = g.seating.map((s) => data.byId.get(g.seats[s].characterId!)!);
		const steps = withNightInfo(
			nightOrder({ night: 'other', sheet: data.nightSheet, inPlay, players: 7 }).steps,
			g,
			characters
		);
		expect(steps.find((s) => s.id === 'cardsharp')!.info).toMatchObject({
			kind: 'death',
			checks: [{ seatId: seats[0], needs: 'player-character' }]
		});
		expect(steps.find((s) => s.id === 'godparent')!.info).toMatchObject({
			kind: 'death',
			checks: [{ seatId: seats[1], verdict: { kind: 'dies', seatIds: [seats[1]] } }]
		});
	});
});
