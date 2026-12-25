import { describe, expect, it } from 'vitest';
import { editionScript, type Script } from '#lib/core/data/index.ts';
import { DEMO_EDITION, DEMO_SEATS, demoGameSteps } from '#lib/core/demo/demo-game.ts';
import {
	createGame,
	dispatch,
	readSavedGame,
	replay,
	systemContext,
	toSavedGame,
	type Command
} from '#lib/core/engine/index.ts';
import { characterLookup } from '#lib/core/model/characters.ts';
import type { Game, GameId } from '#lib/core/model/index.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { publicBoard } from './public-question.ts';
import { questionBoard } from './question-board.ts';

// The board sent with a question (plan M159): what the people asked may see of a live game.

const data = committedGameData();
const loaded = editionScript(DEMO_EDITION, data)!;
const script: Script = {
	meta: loaded.meta,
	entries: loaded.characters.map((c) => ({ kind: 'official', id: c.id }))
};
const ctx = systemContext(characterLookup(data, script));
const SECRET = 'sssh-only-the-storyteller';

/** The demo game on day 2, with something private written everywhere a Storyteller can write. */
function liveGame() {
	const created = createGame({ type: 'CreateGame', script, playerCount: DEMO_SEATS.length }, ctx);
	if (!created.ok) throw new Error(created.error.message);
	let session = created.session;
	const run = (command: Command) => {
		const result = dispatch(session, command, ctx);
		if (!result.ok) throw new Error(`${command.type} refused: ${result.error.message}`);
		session = result.session;
	};
	for (const step of demoGameSteps(session.game.seating, 'day2')) {
		run(typeof step === 'function' ? step(session.game) : step);
	}
	const [first, second] = session.game.seating;
	const note = { title: SECRET, text: SECRET, hidden: false };
	run({ type: 'SetGameNote', ...note });
	run({ type: 'SetSeatNote', seatId: first, ...note });
	run({ type: 'SetBluffs', set: 0, characterIds: ['mayor', 'saint', 'soldier'] });
	run({ type: 'GiveAbility', seatId: second, ability: { text: SECRET } });
	run({
		type: 'SetOverride',
		seatId: first,
		override: { field: 'registersAsDead', value: true, note: SECRET }
	});
	const [held] = Object.values(session.game.seats).flatMap((seat) => seat.reminders);
	run({ type: 'SetReminderNote', reminderId: held.reminderId, note: SECRET });
	return session;
}

/** What a board shows of each seat, in seating order. */
const shown = (game: Game) =>
	game.seating.map((id) => {
		const seat = game.seats[id];
		return {
			characterId: seat.characterId,
			alignment: seat.alignment,
			dead: seat.dead,
			cause: seat.deathCause,
			ghostVoteUsed: seat.ghostVoteUsed,
			overrides: seat.overrides.map(({ field, value }) => ({ field, value })),
			reminders: seat.reminders.map(({ characterId, label }) => ({ characterId, label }))
		};
	});

describe('the board sent with a question', () => {
	const live = liveGame();
	const sent = questionBoard(live.game, 'question' as GameId, (n) => `Seat ${n}`);
	const text = JSON.stringify(sent);

	it('has every character, reminder and death as they stand, on the same day', () => {
		const board = replay(readSavedGame(JSON.parse(text)).log);
		expect(shown(board)).toEqual(shown(live.game));
		expect(board.pastDays).toHaveLength(live.game.pastDays.length);
		expect(board.seating.map((id) => board.seats[id].playerName)).toEqual(
			DEMO_SEATS.map((_, i) => `Seat ${i + 1}`)
		);
	});

	it('has no name, note, bluff or log, though the saved game does', () => {
		const saved = JSON.stringify(toSavedGame(live, 1));
		for (const { name } of DEMO_SEATS) {
			expect(saved).toContain(`"${name}"`);
			expect(text).not.toContain(`"${name}"`);
		}
		expect(saved).toContain(SECRET);
		expect(text).not.toContain(SECRET);
		const board = replay(sent.log);
		expect(board.bluffs).toEqual([]);
		expect(board.today.entries).toEqual([]);
		expect(board.pastDays.flatMap((day) => day.entries)).toEqual([]);
	});

	it("doesn't say which game it is", () => {
		expect(text).not.toContain(live.game.gameId);
		expect(sent.gameId).toBe('question');
	});

	it('is the same board to people you do not know, when it has no pictures of its own', () => {
		expect(JSON.parse(publicBoard(text)!)).toEqual(JSON.parse(text));
	});

	// A new kind of change to a game must be looked at before any of it is sent to others.
	it('is made of these changes only', () => {
		const kinds = new Set(sent.log.entries.flatMap((e) => e.events.map((event) => event.type)));
		expect([...kinds].sort()).toEqual(
			[
				'CharacterAssigned',
				'DayStarted',
				'DeathSet',
				'GameCreated',
				'OverrideSet',
				'ReminderAdded',
				'SeatRenamed'
			].sort()
		);
	});
});
