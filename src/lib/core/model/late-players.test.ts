import { describe, expect, it } from 'vitest';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { inTypeWords } from '#lib/core/data/ruleset/type-text.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { publicProjection } from '#lib/core/sync/public-projection.ts';
import { seatRoles } from '#lib/core/sync/seat-roles.ts';
import { exileThreshold, townCounts } from '#lib/core/rules/day/voting.ts';
import { aliveNonTravellers } from '#lib/core/rules/game-end/game-end-helpers.ts';
import { travellersWithoutAlignment } from '#lib/core/rules/setup/traveller-alignment.ts';
import { WEREWOLF } from '#lib/core/testing/games/index.ts';
import { castWith, run, testCharacters, testScript, warned } from './fixtures.test-support.ts';
import { isLatePlayer } from './late-players.ts';

// Trevor, 2026-12-24: "Travelers needs a generic name for late arriving players, and how they are
// treated".
type Late = Partial<Ruleset['latePlayers']>;
const dealt = ['cardcounter', 'pianoplayer', 'deputy', 'folkhero', 'outlaw'];

/** Clocktower treating its late players this way, in play on day 1 with one more seat added. */
function lateGame(late: Late) {
	const game: Ruleset = { ...MAIN_GAME, latePlayers: { ...MAIN_GAME.latePlayers, ...late } };
	const script = {
		...testScript,
		meta: { ...testScript.meta, id: '_meta' as const, name: 'L', game }
	};
	const cast = castWith({ script })(dealt, () => ({ type: 'NewDay' }));
	const add = { type: 'AddSeat', playerName: 'Late' } as const;
	const session = run(cast.session, cast.ctx, add);
	const id = session.game.seating.at(-1)!;
	const as = (characterId: string, alignment?: string) =>
		run(session, cast.ctx, {
			type: 'AssignCharacter',
			seatId: id,
			characterId,
			...(alignment ? { alignment } : {})
		});
	return { ...cast, session, id, as, warnings: warned(cast.session, cast.ctx, add) };
}

describe('late players', () => {
	it('are Clocktower’s Travellers there, and never a player with an ordinary character', () => {
		const { as, id } = lateGame({});
		expect(isLatePlayer(as('panhandler').game, id, testCharacters)).toBe(true);
		expect(isLatePlayer(as('hiredhand').game, id, testCharacters)).toBe(false);
	});

	it('are known by when they sat down where they play ordinary characters', () => {
		const { as, id, seats } = lateGame({ character: 'as-dealt' });
		const { game } = as('hiredhand');
		expect(isLatePlayer(game, id, testCharacters)).toBe(true);
		expect(isLatePlayer(game, seats[0], testCharacters)).toBe(false);
	});

	it('are exiled, or voted on as anyone is', () => {
		const exiled = lateGame({}).as('panhandler').game;
		expect(exileThreshold(exiled, testCharacters)).toBe(3);
		const voted = lateGame({ removed: 'same-vote' }).as('panhandler').game;
		expect(exileThreshold(voted, testCharacters)).toBeUndefined();
	});

	it('count when few players live only where the game says so', () => {
		const count = (late: Late) =>
			aliveNonTravellers(lateGame(late).as('panhandler').game, testCharacters).length;
		expect(count({})).toBe(5);
		expect(count({ counted: true })).toBe(6);
	});

	it('wait for the host to pick their team, unless their character says it', () => {
		const unset = (late: Late) => {
			const { as, id } = lateGame({ character: 'as-dealt', ...late });
			return travellersWithoutAlignment(as('hiredhand').game, testCharacters).includes(id);
		};
		expect(unset({ team: 'host' })).toBe(true);
		expect(unset({ team: 'character' })).toBe(false);
	});

	it('show their character to the town, or only to their player', () => {
		const shown = lateGame({}).as('panhandler', 'evil');
		const hidden = lateGame({ known: false });
		const game = hidden.as('panhandler', 'evil').game;
		expect(seatRoles(shown.game, testCharacters)[shown.game.seating.at(-1)!]).toEqual({
			alignment: 'evil'
		});
		expect(seatRoles(game, testCharacters)[hidden.id]).toEqual({
			alignment: 'evil',
			characterId: 'panhandler'
		});
		// The town still counts the exile, and never learns the character.
		const seats = publicProjection(game, () => false).seats;
		expect(seats.at(-1)).toMatchObject({ late: true });
		expect(JSON.stringify(seats)).not.toContain('panhandler');
		expect(townCounts(seats, {}, game.script.meta!.game!)).toMatchObject({ exile: 3 });
	});

	it('warn when the game takes nobody once it has started, and never stop the host', () => {
		const { warnings, session } = lateGame({ join: 'before-first-night' });
		expect(warnings).toContain('late-player-in-play');
		expect(session.game.seating).toHaveLength(6);
		expect(lateGame({}).warnings).toEqual([]);
	});

	it('have the app’s own name in a game with no name for them', () => {
		expect(inTypeWords('{traveller_many} are exiled', MAIN_GAME)).toBe('Strangers are exiled');
		expect(inTypeWords('{traveller_many} are exiled', WEREWOLF)).toBe('Late players are exiled');
	});
});
