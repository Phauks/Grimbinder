import { describe, expect, it } from 'vitest';
import lastOrders from '#lib/core/data/games/last-orders.game.json' with { type: 'json' };
import type { GameFile } from '#lib/core/modes/index.ts';
import { createGame, dispatch, systemContext, type GameSession } from '#lib/core/engine/index.ts';
import { characterLookup } from '#lib/core/model/characters.ts';
import { gameEnds } from '#lib/core/rules/game-end/game-end.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { DEMO_END, DEMO_SEATS, demoGameSteps, demoScript } from './demo-game.ts';

// The Features page's demo game (plan M95) is played through the engine's own commands, so it
// must run from start to finish with none refused.

const data = committedGameData();
const script = demoScript(lastOrders as unknown as GameFile, data);
const characters = characterLookup(data, script);
const ctx = systemContext(characters);

function play(upTo: 'day2' | 'over'): GameSession {
	const created = createGame({ type: 'CreateGame', script, playerCount: DEMO_SEATS.length }, ctx);
	if (!created.ok) throw new Error(created.error.message);
	let session = created.session;
	for (const step of demoGameSteps(session.game.seating, upTo)) {
		const command = typeof step === 'function' ? step(session.game) : step;
		const result = dispatch(session, command, ctx);
		if (!result.ok) throw new Error(`${command.type} refused: ${result.error.message}`);
		session = result.session;
	}
	return session;
}

const seatOf = (session: GameSession, name: string) =>
	Object.values(session.game.seats).find((s) => s.playerName === name)!;

describe('the demo game', () => {
	it('stops on day 2 with two nominations, Hal executed and Ben killed in the night', () => {
		const { game } = play('day2');
		expect(game.pastDays).toHaveLength(2);
		expect(game.today.entries.map((e) => e.kind)).toEqual(['nomination', 'nomination']);
		const session = { game } as GameSession;
		expect(seatOf(session, 'Hal').dead).toBe(true);
		expect(seatOf(session, 'Ben').dead).toBe(true);
		expect(gameEnds(game, characters)).toEqual([]);
	});

	it('seats every player on the script, the Impostor as the Deputy they think they are', () => {
		const session = play('day2');
		for (const { name, characterId, shows } of DEMO_SEATS) {
			const seat = seatOf(session, name);
			expect(seat.characterId).toBe(shows ?? characterId);
			expect(characters.get(characterId)).toBeDefined();
		}
		const dev = seatOf(session, 'Dev');
		expect(dev.reminders.map((r) => r.label)).toContain('Is The Impostor');
	});

	it('plays on to the Outlaw dying on day 3, so good wins', () => {
		const { game } = play('over');
		expect(seatOf({ game } as GameSession, 'Gus').dead).toBe(true);
		expect(gameEnds(game, characters).map((e) => e.winner)).toContain(DEMO_END.winner);
	});

	it('says a character of its own game killed the Outlaw', () => {
		const cast: readonly string[] = DEMO_SEATS.map((s) => s.characterId);
		expect(cast).toContain(seatOf(play('over'), 'Gus').deathCause);
	});
});
