import { describe, expect, it } from 'vitest';
import { replay, type Command, type GameSession } from '#lib/core/engine/index.ts';
import { newGame, run, testContext } from '#lib/core/model/fixtures.test-support.ts';
import { SharedGame, shareLog, takeChange, type SharedChange } from './shared-game.ts';

const NAMES = ['Ana', 'Ben', 'Cat', 'Dev', 'Eve', 'Fay'];
const CAST = ['outlaw', 'barkeep', 'impostor', 'deputy', 'gunfighter', 'apothecary'];

/** A table two Storytellers run: their devices, the room, and the messages still on their way. */
function table(played: (seats: string[]) => Command[] = () => []) {
	const { session, ctx, seats } = newGame(NAMES);
	const cast = CAST.map((characterId, i): Command => {
		return { type: 'AssignCharacter', seatId: seats[i], characterId };
	});
	const start = [...cast, ...played(seats)].reduce<GameSession>((s, c) => run(s, ctx, c), session);
	let room = shareLog({ gameId: start.game.gameId, version: 1 }, start.log, 'start');
	const device = (name: string) => {
		const by = { id: name.toLowerCase(), name };
		const context = { ...testContext(), newId: () => crypto.randomUUID() };
		return {
			by,
			game: new SharedGame(start.log, 'start', context, by),
			inbox: [] as SharedChange[]
		};
	};
	const morgan = device('Morgan');
	const riley = device('Riley');
	/** The room hears everything `from` has waiting, and passes on what it takes. */
	const send = (from: typeof morgan) => {
		for (const change of from.game.toSend) {
			const next = takeChange(room, change);
			if (!next) continue;
			room = next;
			for (const to of [morgan, riley]) to.inbox.push(structuredClone(change));
		}
	};
	const hear = (to: typeof morgan) => {
		const clashes = [];
		for (const change of to.inbox.splice(0)) clashes.push(...to.game.hear(change)!);
		return clashes;
	};
	return { seats, morgan, riley, send, hear, room: () => room, ctx };
}

describe('two Storytellers, one game', () => {
	it('shows a change to both, saying who made it', () => {
		const { seats, morgan, riley, send, hear } = table();
		morgan.game.run({ type: 'SetDead', seatId: seats[0], dead: true });
		expect(morgan.game.session.game.seats[seats[0]].dead).toBe(true);
		send(morgan);
		expect([...hear(morgan), ...hear(riley)]).toEqual([]);
		expect(riley.game.session.game).toEqual(morgan.game.session.game);
		expect(riley.game.session.log.entries.at(-1)!.by).toBe('Morgan');
		expect(morgan.game.toSend).toEqual([]);
	});

	it('makes a change again when another came first, with nothing asked', () => {
		const { seats, morgan, riley, send, hear } = table();
		morgan.game.run({ type: 'SetDead', seatId: seats[0], dead: true });
		riley.game.run({ type: 'SetDead', seatId: seats[1], dead: true });
		send(morgan);
		send(riley);
		expect([...hear(morgan), ...hear(riley)]).toEqual([]);
		// The room took only the first, so Riley's goes again.
		expect(riley.game.toSend).toHaveLength(1);
		send(riley);
		hear(morgan);
		hear(riley);
		expect(morgan.game.session.game).toEqual(riley.game.session.game);
		expect(seats.slice(0, 2).every((id) => morgan.game.session.game.seats[id].dead)).toBe(true);
	});

	it('keeps what was done to a reminder that is itself on its way again', () => {
		const { seats, morgan, riley, send, hear } = table();
		morgan.game.run({ type: 'SetDead', seatId: seats[3], dead: true });
		const reminder = { characterId: 'apothecary', label: 'Poisoned' };
		riley.game.run({ type: 'AddReminder', seatId: seats[0], reminder });
		const { reminderId } = riley.game.session.game.seats[seats[0]].reminders[0];
		riley.game.run({ type: 'MoveReminder', reminderId, toSeatId: seats[1] });
		send(morgan);
		expect(hear(riley)).toEqual([]);
		expect(riley.game.session.game.seats[seats[1]].reminders[0].reminderId).toBe(reminderId);
	});

	it('asks when both gave one seat another character', () => {
		const { seats, morgan, riley, send, hear } = table();
		morgan.game.run({ type: 'AssignCharacter', seatId: seats[1], characterId: 'deputy' });
		const mine: Command = { type: 'AssignCharacter', seatId: seats[1], characterId: 'cardcounter' };
		riley.game.run(mine);
		send(morgan);
		const [clash] = hear(riley);
		expect(clash.command).toEqual(mine);
		expect(clash.first).toMatchObject({ by: 'Morgan' });
		// The first one stands until Riley says so.
		expect(riley.game.session.game.seats[seats[1]].characterId).toBe('deputy');
		expect(riley.game.toSend).toEqual([]);
	});

	it('does a thing once when both did it', () => {
		const { seats, morgan, riley, send, hear } = table();
		const reminder = { characterId: 'apothecary', label: 'Poisoned' };
		for (const { game } of [morgan, riley]) {
			game.run({ type: 'AddReminder', seatId: seats[2], reminder });
			game.run({ type: 'SetDead', seatId: seats[4], dead: true });
		}
		send(morgan);
		expect(hear(riley)).toEqual([]);
		expect(riley.game.toSend).toEqual([]);
		expect(riley.game.session.game.seats[seats[2]].reminders).toHaveLength(1);
	});

	it('undoes one change when both press Undo', () => {
		const { seats, morgan, riley, send, hear } = table((s) => [
			{ type: 'SetDead', seatId: s[0], dead: true },
			{ type: 'SetDead', seatId: s[1], dead: true }
		]);
		for (const { game } of [morgan, riley]) game.goTo(game.session.log.cursor - 1);
		send(morgan);
		send(riley);
		hear(morgan);
		hear(riley);
		for (const { game } of [morgan, riley]) {
			expect(seats.slice(0, 2).map((id) => !!game.session.game.seats[id].dead)).toEqual([
				true,
				false
			]);
			expect(game.toSend).toEqual([]);
		}
	});

	it('catches up after being away, without doing its own change twice', () => {
		const { seats, morgan, riley, send, hear, room } = table();
		riley.game.run({ type: 'SetDead', seatId: seats[0], dead: true });
		send(riley);
		// The line dropped before the room's answer, and Morgan went on.
		riley.inbox.length = 0;
		riley.game.run({ type: 'SetDead', seatId: seats[1], dead: true });
		hear(morgan);
		morgan.game.run({ type: 'SetDead', seatId: seats[2], dead: true });
		send(morgan);
		hear(morgan);
		expect(riley.game.hear({ ...riley.inbox[0] })).toBeUndefined();
		riley.inbox.length = 0;
		expect(riley.game.catchUp(morgan.game.session.log, room())).toEqual([]);
		expect(riley.game.toSend).toHaveLength(1);
		const dead = seats.filter((id) => riley.game.session.game.seats[id].dead);
		expect(dead).toEqual(seats.slice(0, 3));
	});

	it('ends with the same game on both, whatever order the messages come in', () => {
		let seed = 7;
		const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
		for (let round = 0; round < 60; round++) {
			const { seats, morgan, riley, send, hear } = table();
			const act = ({ game }: typeof morgan) => {
				const seatId = seats[random(seats.length)];
				const held = game.session.game.seats[seatId].reminders[0];
				const choices: (() => unknown)[] = [
					() => game.run({ type: 'SetDead', seatId, dead: random(2) === 0 }),
					() => game.run({ type: 'AssignCharacter', seatId, characterId: CAST[random(6)] }),
					() =>
						game.run({
							type: 'AddReminder',
							seatId,
							reminder: { characterId: 'apothecary', label: 'Poisoned' }
						}),
					() => held && game.run({ type: 'RemoveReminder', reminderId: held.reminderId }),
					() => game.run({ type: 'SwapSeats', seatA: seatId, seatB: seats[0] }),
					() => game.goTo(game.session.log.cursor - 1),
					() => game.goTo(game.session.log.cursor + 1)
				];
				choices[random(choices.length)]();
			};
			for (let i = 0; i < 40; i++) {
				const who = random(2) ? morgan : riley;
				[act, act, send, hear][random(4)](who);
			}
			for (let i = 0; i < 60; i++)
				for (const who of [morgan, riley]) {
					send(who);
					hear(who);
				}
			expect(morgan.game.toSend).toEqual([]);
			expect(riley.game.toSend).toEqual([]);
			expect(morgan.game.session.log).toEqual(riley.game.session.log);
			expect(morgan.game.session.game).toEqual(riley.game.session.game);
			expect(replay(morgan.game.session.log)).toEqual(morgan.game.session.game);
		}
	});
});

describe('the room taking a change', () => {
	const entry = { at: 1, command: 'SetDead' as const, events: [] };
	const { session } = newGame(NAMES);
	const start = shareLog({ gameId: 'g', version: 1 }, session.log, 'start');

	it('takes only one made on top of the newest', () => {
		const next = takeChange(start, { id: 'a', after: 'start', change: { entry } })!;
		expect(next).toMatchObject({ last: 'a', cursor: start.cursor + 1 });
		expect(takeChange(next, { id: 'b', after: 'start', change: { entry } })).toBeUndefined();
	});

	it('refuses a step outside the log, and what is no change at all', () => {
		for (const change of [{ cursor: 0 }, { cursor: 1.5 }, { cursor: 99 }, {}, null, { entry: 4 }])
			expect(takeChange(start, { id: 'a', after: 'start', change } as never)).toBeUndefined();
	});
});
