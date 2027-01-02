import { describe, expect, it } from 'vitest';
import { toScript } from '#lib/core/data/index.ts';
import {
	createGame,
	dispatch,
	undo,
	type Command,
	type EngineContext,
	type GameSession
} from '#lib/core/engine/index.ts';
import { characterLookup } from '#lib/core/model/index.ts';
import { testGameData, testGameScript } from '#lib/core/testing/game-data.ts';
import { swapDealt } from '#lib/core/rules/setup/bag-plan.ts';
import { historyItems, historyStage, itemSeats, seatChanges, type HistoryPart } from './history.ts';

const data = testGameData();
const script = toScript(testGameScript('first-round'));
const characters = characterLookup(data, script);
let n = 0;
const ctx: EngineContext = { characters, newId: () => `id${++n}`, now: () => 0, random: () => 0 };

function play(...commands: ((s: GameSession) => Command)[]): GameSession {
	const created = createGame({ type: 'CreateGame', script, playerCount: 5 }, ctx);
	if (!created.ok) throw new Error(created.error.message);
	let session = created.session;
	for (const make of commands) {
		const result = dispatch(session, make(session), ctx);
		if (!result.ok) throw new Error(result.error.message);
		session = result.session;
	}
	return session;
}

const first = (s: GameSession) => s.game.seating[0];
const second = (s: GameSession) => s.game.seating[1];
const named = (s: GameSession, name: string) =>
	s.game.seating.find((id) => s.game.seats[id].playerName === name)!;

describe('historyItems', () => {
	it('says who went to another town and who came from one', () => {
		const other = play((s) => ({
			type: 'RenameSeat',
			seatId: first(s),
			playerName: 'Gus' as never
		}));
		const [seat] = other.game.seating.map((id) => other.game.seats[id]);
		const session = play((s) => ({
			type: 'MoveBetweenTowns',
			left: [first(s), second(s)],
			came: [{ seat, position: 0 }]
		}));
		const [{ parts }] = historyItems(session.log.entries, session.log.cursor, characters);
		expect(parts.map((p) => (p.kind === 'text' ? p.text : 'name' in p && p.name)).join('')).toBe(
			'Seat 1 and Seat 2 went to another town, Gus came from another town'
		);
	});

	// Trevor (2026-10-18): drawing a token and confirming it are one line, and one step.
	it('words a confirmed draw as one line saying which token the seat drew', () => {
		const tile = (s: GameSession) => s.game.bag!.order[0];
		const session = play(
			() => ({
				type: 'BuildBag',
				tiles: [{ shows: 'cardcounter', grimoire: 'cardcounter', reminders: [] }],
				includeTravellers: false,
				shuffle: false
			}),
			(s) => ({ type: 'DrawTile', seatId: first(s), tileId: tile(s) }),
			(s) => ({ type: 'ConfirmDraw', tileId: Object.keys(s.game.bag!.tiles)[0] })
		);
		const items = historyItems(session.log.entries, session.log.cursor, characters);
		expect(items.map((i) => i.cursor)).toEqual([4, 2, 1]);
		// Numbered oldest first, with no gap where the draw and its confirmation share a line.
		expect(items.map((i) => i.number)).toEqual([3, 2, 1]);
		expect(items[0].parts).toEqual([
			{ kind: 'seat', seatId: first(session), name: 'Seat 1' },
			{ kind: 'text', text: ' drew ' },
			{ kind: 'character', characterId: 'cardcounter' }
		]);
		// Not yet confirmed: the draw has its own line.
		const drawn = historyItems(session.log.entries.slice(0, 3), 3, characters);
		expect(drawn[0].parts).toEqual([
			{ kind: 'seat', seatId: first(session), name: 'Seat 1' },
			{ kind: 'text', text: ' drew a token' }
		]);
	});
	it('words each change with the seat as it was, newest first', () => {
		const session = play(
			(s) => ({ type: 'RenameSeat', seatId: first(s), playerName: 'Ana' }),
			(s) => ({ type: 'AssignCharacter', seatId: first(s), characterId: 'outlaw' }),
			(s) => ({ type: 'SwapSeats', seatA: first(s), seatB: second(s) })
		);
		const items = historyItems(session.log.entries, session.log.cursor, characters);
		const ana = named(session, 'Ana');
		expect(items.map((i) => i.cursor)).toEqual([4, 3, 1]);
		expect(items[0].parts).toEqual([
			{ kind: 'text', text: 'Swapped ' },
			{ kind: 'seat', seatId: ana, name: 'Ana', characterId: 'outlaw', alignment: 'evil' },
			{ kind: 'text', text: ' and ' },
			{ kind: 'seat', seatId: first(session), name: 'Seat 2' }
		]);
		expect(items[1].parts).toEqual([
			{ kind: 'text', text: 'Seat 1: ' },
			{ kind: 'seat', seatId: ana, name: 'Ana', characterId: 'outlaw', alignment: 'evil' }
		]);
		expect(items[2].parts).toEqual([{ kind: 'text', text: 'New game: First Round, 5 seats' }]);
	});

	it('words a note given to a player, or back to the game, as one line', () => {
		// Trevor, 2026-11-19: "assign a note to a player or generally to the game".
		const session = play(
			(s) => ({ type: 'RenameSeat', seatId: first(s), playerName: 'Ana' }),
			() => ({ type: 'SetGameNote', title: 'Word', text: 'lantern', hidden: false }),
			(s) => ({ type: 'MoveNote', noteId: 'n1', from: 'game', to: first(s) }),
			(s) => ({ type: 'MoveNote', noteId: 'n1', from: first(s), to: 'game' })
		);
		const items = historyItems(session.log.entries, session.log.cursor, characters);
		expect(items[1].parts).toEqual([
			{ kind: 'text', text: 'Note given to ' },
			{ kind: 'seat', seatId: first(session), name: 'Ana' },
			{ kind: 'text', text: ': Word' }
		]);
		expect(items[0].parts).toEqual([{ kind: 'text', text: 'Note given to the game: Word' }]);
	});

	it('marks undone changes, which stay until a new change', () => {
		const session = undo(
			play((s) => ({ type: 'RenameSeat', seatId: first(s), playerName: 'Ana' }))
		);
		const items = historyItems(session.log.entries, session.log.cursor, characters);
		expect(items[0]).toMatchObject({ cursor: 2, undone: true });
		expect(items[1]).toMatchObject({ cursor: 1, undone: false });
	});

	it('words seat order changes: a rotation and a move', () => {
		const session = play(
			(s) => ({ type: 'RenameSeat', seatId: first(s), playerName: 'Ana' }),
			() => ({ type: 'RotateSeats', direction: 'clockwise' }),
			(s) => ({ type: 'MoveSeat', seatId: s.game.seating[1], position: 3 })
		);
		const [moved, rotated] = historyItems(session.log.entries, session.log.cursor, characters);
		expect(rotated.parts).toEqual([{ kind: 'text', text: 'Rotated the seats clockwise' }]);
		expect(moved.parts).toEqual([
			{ kind: 'seat', seatId: named(session, 'Ana'), name: 'Ana' },
			{ kind: 'text', text: ' moved to seat 4' }
		]);
	});

	it("words day log changes in the day screen's words", () => {
		const session = play(
			(s) => ({ type: 'RenameSeat', seatId: first(s), playerName: 'Ana' }),
			(s) => ({ type: 'RenameSeat', seatId: second(s), playerName: 'Ben' }),
			(s) => ({ type: 'Nominate', nominator: first(s), nominee: second(s) }),
			() => ({ type: 'SetDayMark', mark: 'demon-voted', value: true })
		);
		const [voted, nominated] = historyItems(session.log.entries, session.log.cursor, characters);
		expect(nominated.parts).toEqual([
			{ kind: 'seat', seatId: first(session), name: 'Ana' },
			{ kind: 'text', text: ' nominated ' },
			{ kind: 'seat', seatId: second(session), name: 'Ben' }
		]);
		expect(voted.parts).toEqual([{ kind: 'text', text: 'Beast voted' }]);
	});

	it('reads recorded votes as the nomination, not as the ghost vote they spent', () => {
		const session = play(
			(s) => ({ type: 'SetDead', seatId: first(s), dead: true }),
			(s) => ({ type: 'Nominate', nominator: second(s), nominee: s.game.seating[2] }),
			(s) => ({
				type: 'RecordVotes',
				entryId: s.game.today.entries.at(-1)!.entryId,
				voters: [first(s), second(s)]
			})
		);
		const [voted] = historyItems(session.log.entries, session.log.cursor, characters);
		expect(voted.parts.at(-1)).toEqual({ kind: 'text', text: ': 2 votes, 2 needed, on the block' });
	});

	// Who a day ability was used on (Trevor, 2026-10-30): whom the Gunfighter chose
	// (Gunfighter), who nominated the Newlywed
	// (Newlywed).
	it('names the player a day ability was used on', () => {
		const session = play(
			(s) => ({ type: 'RenameSeat', seatId: first(s), playerName: 'Ana' }),
			(s) => ({ type: 'RenameSeat', seatId: second(s), playerName: 'Ben' }),
			(s) => ({ type: 'AssignCharacter', seatId: first(s), characterId: 'gunfighter' }),
			(s) => ({ type: 'AssignCharacter', seatId: second(s), characterId: 'newlywed' }),
			(s) => ({ type: 'UseAbility', seatId: first(s), characterId: 'gunfighter', on: second(s) }),
			(s) => ({ type: 'UseAbility', seatId: second(s), characterId: 'newlywed', on: first(s) })
		);
		const [virgin, slayer] = historyItems(session.log.entries, session.log.cursor, characters);
		const text = (parts: typeof slayer.parts) =>
			parts.map((p) => (p.kind === 'text' ? p.text : `[${p.kind}]`)).join('');
		expect(text(slayer.parts)).toBe('[character] ([seat]) used their ability on [seat]');
		expect(text(virgin.parts)).toBe('[character] ([seat]) used their ability, nominated by [seat]');
	});
});

// Trevor, 2026-12-23: one thing that happened is one line.
describe('historyItems: steps that are one thing that happened', () => {
	const words = (item: { parts: readonly HistoryPart[] }) =>
		item.parts
			.map((p) => (p.kind === 'text' ? p.text : p.kind === 'seat' ? p.name : `[${p.kind}]`))
			.join('');
	const lines = (s: GameSession, cursor = s.log.cursor) =>
		historyItems(s.log.entries, cursor, characters);
	const third = (s: GameSession) => s.game.seating[2];
	const nominate = (s: GameSession): Command => ({
		type: 'Nominate',
		nominator: first(s),
		nominee: second(s)
	});
	const votes =
		(...count: number[]) =>
		(s: GameSession): Command => ({
			type: 'RecordVotes',
			entryId: s.game.today.entries.findLast((e) => e.kind === 'nomination')!.entryId,
			voters: count.map((i) => s.game.seating[i])
		});
	const poisoned = { characterId: 'apothecary', label: 'Poisoned' };
	const dead = { characterId: 'outlaw', label: 'Dead' };

	it('tells a nomination with its votes, what they needed and what came of them', () => {
		const session = play(nominate, votes(0, 1));
		const [line, ...rest] = lines(session);
		expect(words(line)).toBe('Seat 1 nominated Seat 2: 2 votes, 3 needed, not enough');
		expect(line).toMatchObject({ from: 1, cursor: 3, number: 2 });
		expect(rest).toHaveLength(1);
		// Corrected straight after, it is still that nomination's line.
		const corrected = lines(play(nominate, votes(0, 1), votes(0, 1, 2)));
		expect(corrected.map(words)[0]).toBe(
			'Seat 1 nominated Seat 2: 3 votes, 3 needed, on the block'
		);
		expect(corrected).toHaveLength(2);
	});

	it('keeps them apart where only one of them is undone, or came after the end', () => {
		const session = play(nominate, votes(0, 1));
		expect(lines(session, 2).map((l) => [words(l), l.undone])).toEqual([
			['Seat 1 nominated Seat 2: 2 votes, 3 needed, not enough', true],
			['Seat 1 nominated Seat 2', false],
			['New game: First Round, 5 seats', false]
		]);
		expect(historyItems(session.log.entries, 1, characters, 2)).toHaveLength(3);
		expect(historyItems(session.log.entries, 1, characters, 3)).toHaveLength(2);
	});

	it('tells votes counted after something else in a line of their own', () => {
		const session = play(
			nominate,
			(s) => ({ type: 'AddReminder', seatId: third(s), reminder: poisoned }),
			votes(0, 1)
		);
		expect(lines(session)).toHaveLength(4);
	});

	it('tells a death and the reminder that marks it, whichever came first', () => {
		const die = (s: GameSession): Command => ({
			type: 'SetDead',
			seatId: first(s),
			dead: true,
			cause: 'demon'
		});
		const mark = (s: GameSession): Command => ({
			type: 'AddReminder',
			seatId: first(s),
			reminder: dead
		});
		for (const session of [play(die, mark), play(mark, die)]) {
			expect(lines(session)).toHaveLength(2);
			expect(words(lines(session)[0])).toMatch(/^Seat 1 died \(/);
		}
		// Another player's reminder is another thing.
		const other = play(die, (s) => ({ type: 'AddReminder', seatId: second(s), reminder: dead }));
		expect(lines(other)).toHaveLength(3);
	});

	it('tells a reminder taken off one player and put on another as a move', () => {
		const poison = (s: GameSession): Command => ({
			type: 'AddReminder',
			seatId: first(s),
			reminder: poisoned
		});
		const lift = (s: GameSession): Command => ({
			type: 'RemoveReminder',
			reminderId: s.game.seats[first(s)].reminders[0].reminderId
		});
		const moved = play(poison, lift, (s) => ({
			type: 'AddReminder',
			seatId: second(s),
			reminder: poisoned
		}));
		expect(words(lines(moved)[0])).toBe('[reminder] moved from Seat 1 to Seat 2');
		const another = play(poison, lift, (s) => ({
			type: 'AddReminder',
			seatId: second(s),
			reminder: dead
		}));
		expect(lines(another)).toHaveLength(4);
	});

	it('keeps a later character change apart from a new name', () => {
		const session = play(
			(s) => ({ type: 'AssignCharacter', seatId: first(s), characterId: 'cardcounter' }),
			(s) => ({ type: 'RenameSeat', seatId: first(s), playerName: 'Ana' }),
			(s) => ({ type: 'AssignCharacter', seatId: first(s), characterId: 'outlaw' })
		);
		expect(lines(session)).toHaveLength(4);
	});
});

describe('historyItems: swapped characters', () => {
	// A Demon swapping with the player who chose it
	// is one line naming both players with the characters they had, not "is" lines.
	it('words a character swap as one line with both players as they were', () => {
		const session = play(
			(s) => ({ type: 'AssignCharacter', seatId: first(s), characterId: 'cardcounter' }),
			(s) => ({ type: 'AssignCharacter', seatId: second(s), characterId: 'outlaw' }),
			(s) => ({ type: 'SwapCharacters', seatId: second(s), withSeatId: first(s) })
		);
		const [swap] = historyItems(session.log.entries, session.log.cursor, characters);
		expect(swap.parts).toEqual([
			{ kind: 'text', text: 'Swapped the characters of ' },
			expect.objectContaining({ kind: 'seat', seatId: second(session), characterId: 'outlaw' }),
			{ kind: 'text', text: ' and ' },
			expect.objectContaining({ kind: 'seat', seatId: first(session), characterId: 'cardcounter' })
		]);
	});
});

describe('itemSeats', () => {
	// Trevor (2026-10-19): a Saloon Owner turned Outlaw, beside an Outlaw, is filtered as two players.
	it('names the seats an entry is about, whatever character each had', () => {
		const session = play(
			(s) => ({ type: 'AssignCharacter', seatId: first(s), characterId: 'saloonowner' }),
			(s) => ({ type: 'AssignCharacter', seatId: second(s), characterId: 'outlaw' }),
			(s) => ({ type: 'AssignCharacter', seatId: first(s), characterId: 'outlaw' }),
			(s) => ({ type: 'SwapSeats', seatA: first(s), seatB: second(s) })
		);
		const [swapped, turned, imp, mayor] = historyItems(
			session.log.entries,
			session.log.cursor,
			characters
		);
		const [a, b] = [second(session), first(session)];
		expect(itemSeats(mayor)).toEqual([a]);
		expect(itemSeats(imp)).toEqual([b]);
		expect(itemSeats(turned)).toEqual([a]);
		expect(itemSeats(swapped)).toEqual([a, b]);
	});
});

describe('seatChanges', () => {
	it("lists a seat's character and alignment changes, not its first character", () => {
		// The Body Hopper jumps into an Outsider, who becomes the evil Body Hopper
		// (Body Hopper); here shown as a Loner turned evil.
		const session = play(
			(s) => ({ type: 'AssignCharacter', seatId: first(s), characterId: 'loner' }),
			(s) => ({ type: 'AssignCharacter', seatId: second(s), characterId: 'outlaw' }),
			(s) => ({ type: 'AssignCharacter', seatId: first(s), characterId: 'outlaw' }),
			(s) => ({ type: 'SetAlignment', seatId: first(s), alignment: 'evil' })
		);
		const seatId = first(session);
		expect(seatChanges(session.log.entries, session.log.cursor, seatId)).toEqual([
			{ kind: 'character', at: 0, from: 'loner', to: 'outlaw' },
			{ kind: 'alignment', at: 0, from: 'good', to: 'evil' }
		]);
		expect(seatChanges(session.log.entries, session.log.cursor, second(session))).toEqual([]);
		// Undone changes are not shown.
		expect(seatChanges(session.log.entries, session.log.cursor - 2, seatId)).toEqual([]);
	});

	// Trevor, 2026-12-22: the deal is checked before anyone sees theirs.
	it('tells a swap of the deal in one line, and as no change of character', () => {
		const tiles = ['pianoplayer', 'outlaw'] as const;
		const dealt = play(
			() => ({
				type: 'BuildBag',
				tiles: tiles.map((id) => ({ shows: id, grimoire: id })),
				includeTravellers: false,
				shuffle: false
			}),
			(s) => ({ type: 'DrawTile', seatId: first(s) }),
			(s) => ({ type: 'ConfirmDraw', tileId: Object.keys(s.game.bag!.tiles)[0] }),
			(s) => ({ type: 'DrawTile', seatId: second(s) }),
			(s) => ({ type: 'ConfirmDraw', tileId: Object.keys(s.game.bag!.tiles)[1] }),
			(s) => ({ type: 'MoveDealtTiles', moves: swapDealt(s.game, first(s), second(s)) })
		);
		const { entries, cursor } = dealt.log;
		expect(dealt.game.seats[first(dealt)].characterId).toBe('outlaw');
		expect(seatChanges(entries, cursor, first(dealt))).toEqual([]);
		const [line] = historyItems(entries, cursor, characters);
		expect(line.parts[0]).toMatchObject({ text: 'Swapped the characters of ' });
		expect(itemSeats(line)).toEqual([second(dealt), first(dealt)]);
	});
});

describe('historyStage', () => {
	it('puts each entry in Setup, a night or a day (Trevor, 2026-11-19)', () => {
		const starts = { game: 100, nights: { 2: 300 } };
		expect(historyStage({ at: 50, days: 0 }, starts)).toEqual({ kind: 'setup' });
		expect(historyStage({ at: 150, days: 0 }, starts)).toEqual({ kind: 'night', number: 1 });
		expect(historyStage({ at: 200, days: 1 }, starts)).toEqual({ kind: 'day', number: 1 });
		expect(historyStage({ at: 350, days: 1 }, starts)).toEqual({ kind: 'night', number: 2 });
		expect(historyStage({ at: 400, days: 2 }, starts)).toEqual({ kind: 'day', number: 2 });
	});

	it("keeps a night this device didn't see begin in the day before it", () => {
		expect(historyStage({ at: 999, days: 1 }, { nights: {} })).toEqual({ kind: 'day', number: 1 });
		expect(historyStage({ at: 999, days: 0 }, { nights: {} })).toEqual({ kind: 'setup' });
	});
});
