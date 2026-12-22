import { describe, expect, it } from 'vitest';
import { editionScript, toScript } from '#lib/core/data/index.ts';
import {
	createGame,
	dispatch,
	undo,
	type Command,
	type EngineContext,
	type GameSession
} from '#lib/core/engine/index.ts';
import { characterLookup } from '#lib/core/model/index.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { swapDealt } from '#lib/core/rules/setup/bag-plan.ts';
import { historyItems, historyStage, itemSeats, seatChanges } from './history.ts';

const data = committedGameData();
const script = toScript(editionScript('tb', data)!);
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
	it('says which night or day the game went back to', () => {
		const session = play(
			() => ({ type: 'NewDay' }),
			() => ({ type: 'NewDay' }),
			() => ({ type: 'GoToDay', days: 1, phase: 'night' }),
			() => ({ type: 'GoToDay', days: 0, phase: 'night' })
		);
		const items = historyItems(session.log.entries, session.log.cursor, characters);
		expect(items.slice(0, 2).map((i) => i.parts)).toEqual([
			[{ kind: 'text', text: 'Went back to Night 1' }],
			[{ kind: 'text', text: 'Went back to Night 2' }]
		]);
	});

	// Trevor (2026-10-18): drawing a token and confirming it are one line, and one step.
	it('words a confirmed draw as one line saying which token the seat drew', () => {
		const tile = (s: GameSession) => s.game.bag!.order[0];
		const session = play(
			() => ({
				type: 'BuildBag',
				tiles: [{ shows: 'chef', grimoire: 'chef', reminders: [] }],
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
			{ kind: 'character', characterId: 'chef' }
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
			(s) => ({ type: 'AssignCharacter', seatId: first(s), characterId: 'imp' }),
			(s) => ({ type: 'SwapSeats', seatA: first(s), seatB: second(s) })
		);
		const items = historyItems(session.log.entries, session.log.cursor, characters);
		const ana = named(session, 'Ana');
		expect(items.map((i) => i.cursor)).toEqual([4, 3, 2, 1]);
		expect(items[0].parts).toEqual([
			{ kind: 'text', text: 'Swapped ' },
			{ kind: 'seat', seatId: ana, name: 'Ana', characterId: 'imp', alignment: 'evil' },
			{ kind: 'text', text: ' and ' },
			{ kind: 'seat', seatId: first(session), name: 'Seat 2' }
		]);
		expect(items[1].parts).toEqual([
			{ kind: 'seat', seatId: ana, name: 'Ana' },
			{ kind: 'text', text: ' is ' },
			{ kind: 'character', characterId: 'imp' }
		]);
		expect(items[3].parts).toEqual([{ kind: 'text', text: 'New game: Trouble Brewing, 5 seats' }]);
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
		expect(voted.parts).toEqual([{ kind: 'text', text: 'Demon voted' }]);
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
		expect(voted.parts.at(-1)).toEqual({ kind: 'text', text: ', 2 voted' });
	});

	// Who a day ability was used on (Trevor, 2026-10-30): whom the Slayer chose
	// (https://wiki.bloodontheclocktower.com/Slayer), who nominated the Virgin
	// (https://wiki.bloodontheclocktower.com/Virgin).
	it('names the player a day ability was used on', () => {
		const session = play(
			(s) => ({ type: 'RenameSeat', seatId: first(s), playerName: 'Ana' }),
			(s) => ({ type: 'RenameSeat', seatId: second(s), playerName: 'Ben' }),
			(s) => ({ type: 'AssignCharacter', seatId: first(s), characterId: 'slayer' }),
			(s) => ({ type: 'AssignCharacter', seatId: second(s), characterId: 'virgin' }),
			(s) => ({ type: 'UseAbility', seatId: first(s), characterId: 'slayer', on: second(s) }),
			(s) => ({ type: 'UseAbility', seatId: second(s), characterId: 'virgin', on: first(s) })
		);
		const [virgin, slayer] = historyItems(session.log.entries, session.log.cursor, characters);
		const text = (parts: typeof slayer.parts) =>
			parts.map((p) => (p.kind === 'text' ? p.text : `[${p.kind}]`)).join('');
		expect(text(slayer.parts)).toBe('[character] ([seat]) used their ability on [seat]');
		expect(text(virgin.parts)).toBe('[character] ([seat]) used their ability, nominated by [seat]');
	});
});

describe('historyItems: swapped characters', () => {
	// A Demon swapping with the player who chose it (https://wiki.bloodontheclocktower.com/Snake_Charmer)
	// is one line naming both players with the characters they had, not "is" lines.
	it('words a character swap as one line with both players as they were', () => {
		const session = play(
			(s) => ({ type: 'AssignCharacter', seatId: first(s), characterId: 'chef' }),
			(s) => ({ type: 'AssignCharacter', seatId: second(s), characterId: 'imp' }),
			(s) => ({ type: 'SwapCharacters', seatId: second(s), withSeatId: first(s) })
		);
		const [swap] = historyItems(session.log.entries, session.log.cursor, characters);
		expect(swap.parts).toEqual([
			{ kind: 'text', text: 'Swapped the characters of ' },
			expect.objectContaining({ kind: 'seat', seatId: second(session), characterId: 'imp' }),
			{ kind: 'text', text: ' and ' },
			expect.objectContaining({ kind: 'seat', seatId: first(session), characterId: 'chef' })
		]);
	});
});

describe('itemSeats', () => {
	// Trevor (2026-10-19): a Mayor turned Imp, beside an Imp, is filtered as two players.
	it('names the seats an entry is about, whatever character each had', () => {
		const session = play(
			(s) => ({ type: 'AssignCharacter', seatId: first(s), characterId: 'mayor' }),
			(s) => ({ type: 'AssignCharacter', seatId: second(s), characterId: 'imp' }),
			(s) => ({ type: 'AssignCharacter', seatId: first(s), characterId: 'imp' }),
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
		// The Fang Gu jumps into an Outsider, who becomes the evil Fang Gu
		// (https://wiki.bloodontheclocktower.com/Fang_Gu); here shown as a Recluse turned evil.
		const session = play(
			(s) => ({ type: 'AssignCharacter', seatId: first(s), characterId: 'recluse' }),
			(s) => ({ type: 'AssignCharacter', seatId: second(s), characterId: 'imp' }),
			(s) => ({ type: 'AssignCharacter', seatId: first(s), characterId: 'imp' }),
			(s) => ({ type: 'SetAlignment', seatId: first(s), alignment: 'evil' })
		);
		const seatId = first(session);
		expect(seatChanges(session.log.entries, session.log.cursor, seatId)).toEqual([
			{ kind: 'character', at: 0, from: 'recluse', to: 'imp' },
			{ kind: 'alignment', at: 0, from: 'good', to: 'evil' }
		]);
		expect(seatChanges(session.log.entries, session.log.cursor, second(session))).toEqual([]);
		// Undone changes are not shown.
		expect(seatChanges(session.log.entries, session.log.cursor - 2, seatId)).toEqual([]);
	});

	// Trevor, 2026-12-22: the deal is checked before anyone sees theirs.
	it('tells a swap of the deal in one line, and as no change of character', () => {
		const tiles = ['empath', 'imp'] as const;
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
		expect(dealt.game.seats[first(dealt)].characterId).toBe('imp');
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
