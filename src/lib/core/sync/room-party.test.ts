import { listed, QUESTION_KINDS } from '#lib/core/testing/word-games/lists.ts';
import {
	BEFORE_SUNUP,
	CROOKED_COUNCIL,
	CROSSED_WIRES,
	DRY_COUNTY,
	FOOLS_GOLD,
	MOONWORD,
	OUT_OF_PLACE,
	PIE_THIEF,
	TWO_CABINS,
	UNDER_YOUR_HAT,
	nightRules,
	roomsRules
} from '#lib/core/testing/games/game-files.test-support.ts';
import { rosterOf, seatsOf } from '../../../../worker/room-voice-roster.ts';
import { newVoiceState, receives } from './room-voice.ts';
import { describe, expect, it } from 'vitest';
import type { AskTable } from '#lib/core/word-games/ask-party.ts';
import type { BluffGame } from '#lib/core/word-games/bluff.ts';
import type { PlaceTable } from '#lib/core/word-games/place-party.ts';
import type { ClueTable } from '#lib/core/word-games/clues-party.ts';
import { hostView, join, newRoom, playerView, setName, type RoomState } from './room.ts';
import {
	closeParty,
	openParty,
	partyAct,
	partyAfter,
	partyHostMessage,
	partyHostView,
	partySeats,
	PARTY_COMMUNICATION,
	startParty
} from './room-party.ts';

// A game with no Storyteller keeps its hidden state on the room server (Trevor, 2026-12-17):
// each phone is sent its own seat's card and the table, never another seat's card.

const IDS = ['m0', 'm1', 'm2', 'm3', 'm4', 'm5'];
const random = () => 0.5;

function lobby(): RoomState {
	let r = openParty(newRoom('hash'), TWO_CABINS);
	IDS.forEach((id, i) => (r = setName(join(r, id)!, id, { name: `P${i}` })));
	return r;
}

const started = () =>
	startParty(
		lobby(),
		{ setup: { rounds: 3, extras: [], seconds: [180, 120, 60] }, members: IDS },
		'g1',
		random,
		0
	);

describe('party games in the room', () => {
	it('waits with its clock while nobody is there', () => {
		const ready = started();
		// Nothing runs yet.
		expect(partyAfter(ready, 1000, 9000)).toBe(ready);
		const on = partyAct(ready, 'host', { type: 'begin' }, random, 1000);
		const left = (r: RoomState, now: number) =>
			(partyHostView(r, now)!.table as { clock: { left: number } }).clock.left;
		const was = left(on, 31_000);
		expect(was).toBe(150_000);
		const back = partyAfter(on, 31_000, 5_000_000);
		expect(left(back, 5_000_000)).toBe(was);
		expect(left(back, 5_010_000)).toBe(was - 10_000);
	});

	it('opens a lobby that lists the named phones', () => {
		const r = lobby();
		expect(playerView(r, 'm0').party).toMatchObject({
			kind: 'two-cabins',
			file: roomsRules(),
			lobby: ['P0', 'P1', 'P2', 'P3', 'P4', 'P5']
		});
		expect(hostView(r).party?.lobby?.[0]).toEqual({ memberId: 'm0', name: 'P0' });
		expect(openParty(r, undefined)).toBe(r);
	});

	it('starts only with named phones, in the game’s player range', () => {
		const r = lobby();
		const setup = { rounds: 3, extras: [], seconds: [180, 120, 60] };
		expect(startParty(r, { setup, members: IDS.slice(0, 5) }, 'g', random, 0)).toBe(r);
		expect(
			startParty(r, { setup, members: [...IDS.slice(0, 5), 'stranger'] }, 'g', random, 0)
		).toBe(r);
		expect(startParty(r, { setup, members: [...IDS.slice(0, 5), 'm0'] }, 'g', random, 0)).toBe(r);
		expect(startParty(r, { setup: { rounds: 7 }, members: IDS }, 'g', random, 0)).toBe(r);
		expect(started().party?.game?.members).toEqual(IDS);
	});

	it('sends each phone its own card and no one else’s', () => {
		const r = started();
		const state = r.party?.game?.state as { cards: string[] };
		const view = playerView(r, 'm2').party;
		expect(view?.seat).toBe(2);
		expect(view?.mine).toMatchObject({ card: state.cards[2] });
		// The table names no card until the game is done.
		const table = JSON.stringify(view?.table);
		for (const card of ['mayor', 'dynamiter', 'bookmaker']) expect(table).not.toContain(card);
		expect(JSON.stringify({ ...hostView(r).party, file: undefined })).not.toContain('"mayor"');
	});

	it('has its table from the first person in it, before anyone else joins', () => {
		let r = openParty(newRoom('hash'), CROOKED_COUNCIL);
		expect(playerView(join(r, 'm0')!, 'm0').party).toMatchObject({ lobby: [], people: [] });
		r = setName(join(r, 'm0')!, 'm0', { name: 'P0' });
		expect(playerView(r, 'm0').party?.people).toEqual([
			expect.objectContaining({ id: 'm0', name: 'P0' })
		]);
	});

	it('goes back to its lobby when the game it holds is in another format', () => {
		const three = IDS.slice(0, 3);
		const cards = { outlaw: 2, tracker: 1, pickpocket: 1, 'card-sharp': 1, settler: 1 };
		let r = openParty(newRoom('hash'), BEFORE_SUNUP);
		three.forEach((id, i) => (r = setName(join(r, id)!, id, { name: `P${i}` })));
		r = startParty(r, { setup: { cards }, members: three }, 'g1', random, 0);
		expect(playerView(r, 'm0').party?.seat).toBe(0);
		const { party } = r;
		const old = {
			...r,
			party: { ...party!, game: { ...party!.game!, state: { format: 1, players: ['P0'] } } }
		};
		expect(playerView(old, 'm0').party).toMatchObject({
			kind: 'before-sunup',
			file: nightRules('before-sunup'),
			lobby: ['P0', 'P1', 'P2']
		});
		expect(partyAct(old, { memberId: 'm0' }, { type: 'done' }, random, 1)).toBe(old);
	});

	it('takes moves from seated phones and the host, and drops the rest', () => {
		const r = started();
		const begun = partyAct(r, 'host', { type: 'begin' }, random, 10);
		expect((begun.party?.game?.state as { phase: string }).phase).toBe('round');
		expect(partyAct(begun, { memberId: 'stranger' }, { type: 'time-up' }, random, 1e9)).toBe(begun);
		expect(partyAct(begun, { memberId: 'm0' }, { type: 'nonsense' }, random, 1e9)).toBe(begun);
		const over = partyAct(begun, { memberId: 'm0' }, { type: 'time-up' }, random, 1e9);
		expect((over.party?.game?.state as { phase: string }).phase).toBe('pick');
	});

	it('closes, leaving the room as it was', () => {
		const r = partyHostMessage(started(), { type: 'party-close' }, () => 'g2', random, 0);
		expect(r.party).toBeUndefined();
		expect(playerView(r, 'm0').party).toBeUndefined();
		expect(closeParty(r)).toBe(r);
	});
});

describe('a game played from its own file', () => {
	const file = { ...structuredClone(DRY_COUNTY), id: 'my-quests', name: 'My quests' };
	const open = (sent: unknown) => {
		let r = openParty(newRoom('hash'), sent);
		IDS.forEach((id, i) => (r = setName(join(r, id)!, id, { name: `P${i}` })));
		return r;
	};

	it('opens, deals and plays, sending each phone the file it needs to show it', () => {
		const r = open(file);
		expect(playerView(r, 'm0').party).toMatchObject({
			kind: 'my-quests',
			file: { name: 'My quests' }
		});
		const started = startParty(r, { setup: undefined, members: IDS }, 'g1', random, 0);
		const state = started.party?.game?.state as { leader: number; roles: string[] };
		const seat = state.roles.indexOf('bootlegger');
		const view = playerView(started, IDS[seat]!).party;
		expect(view).toMatchObject({ kind: 'my-quests', file: { id: 'my-quests' }, seat });
		expect(view?.mine).toMatchObject({ role: 'bootlegger', knows: [] });
		// No phone is told another seat's role by the table.
		expect(view?.table).not.toHaveProperty('roles');
		const nominate = { kind: 'nominate', seats: [0, 1] };
		const next = partyAct(started, { memberId: IDS[state.leader]! }, nominate, random, 0);
		expect(playerView(next, 'm0').party?.table).toMatchObject({ phase: 'vote', nominated: [0, 1] });
		expect(next.party?.file?.id).toBe('my-quests');
	});

	it('plays a one night game of cards, each phone told its own card and the file', () => {
		const r = open({ ...BEFORE_SUNUP, id: 'long-night', name: 'Long Night' });
		const setup = { cards: { ...BEFORE_SUNUP.night.cards.first, settler: 3, barfly: 1 } };
		const started = startParty(r, { setup, members: IDS }, 'g1', random, 0);
		const view = playerView(started, 'm0').party;
		expect(view).toMatchObject({ kind: 'long-night', file: { name: 'Long Night' }, seat: 0 });
		expect(view?.mine).toHaveProperty('card');
		expect(JSON.stringify(view?.table)).not.toContain('dealt');
		const done = partyAct(started, { memberId: 'm0' }, { type: 'done' }, random, 0);
		expect(done.party?.file?.id).toBe('long-night');
	});

	it('plays a one night game of dice', () => {
		const r = open({ ...PIE_THIEF, id: 'crumbs', name: 'Crumbs' });
		const setup = { optional: [], clockSeconds: 60 };
		const started = startParty(r, { setup, members: IDS }, 'g1', random, 0);
		expect(playerView(started, 'm0').party).toMatchObject({ kind: 'crumbs', seat: 0 });
		expect(playerView(started, 'm0').party?.mine).toHaveProperty('dice');
	});

	it('plays a secret word game, each phone told its own word and never which word it is', () => {
		const r = open({ ...CROSSED_WIRES, id: 'odd-one', name: 'Odd One' });
		const counts = { 'crossed-wire': 1, 'dead-line': 0 };
		const setup = { rounds: 1, counts, ...listed('animals'), grid: false };
		const started = startParty(r, { setup, members: IDS }, 'g1', random, 0);
		const { word, near, roles } = (started.party?.game?.state as ClueTable).game.round;
		IDS.forEach((id, seat) => {
			const view = playerView(started, id).party;
			expect(view).toMatchObject({ kind: 'odd-one', file: { name: 'Odd One' }, seat });
			const mine = roles[seat] === 'crossed-wire' ? near : word;
			expect(view?.mine).toMatchObject({ card: { word: mine } });
			// The file names every role; the rest of what the phone is told names none but its own.
			const told = { ...view, file: undefined };
			expect(JSON.stringify(told)).not.toContain('crossed-wire');
			expect(JSON.stringify(told)).not.toContain(mine === word ? near : word);
		});
		const seen = partyAct(started, { memberId: 'm0' }, { type: 'seen' }, random, 0);
		expect(playerView(seen, 'm0').party?.mine).toMatchObject({ seen: true });
		expect(seen.party?.file?.id).toBe('odd-one');
	});

	it('plays a game of questions, the word only on the phones that have it', () => {
		const r = open({ ...MOONWORD, id: 'who-knew', name: 'Who Knew' });
		const setup = { ...listed('animals'), seconds: 240 };
		const started = startParty(r, { setup, members: IDS }, 'g1', random, 0);
		const { word, roles, answerer } = (started.party?.game?.state as AskTable).game.round;
		IDS.forEach((id, seat) => {
			const view = playerView(started, id).party;
			expect(view).toMatchObject({ kind: 'who-knew', file: { name: 'Who Knew' }, seat });
			const knows = seat === answerer || roles[seat] !== 'villager';
			const told = JSON.stringify({ ...view, file: undefined });
			expect(told.includes(word)).toBe(knows);
			for (const role of ['seer', 'werewolf'])
				expect(told.includes(role)).toBe(roles[seat] === role);
		});
	});

	it('plays a game of places, the place on every phone but one', () => {
		const r = open({ ...OUT_OF_PLACE, id: 'where-are-we', name: 'Where Are We' });
		const started = startParty(r, { setup: { seconds: 480 }, members: IDS }, 'g1', random, 0);
		const { place, odd } = (started.party?.game?.state as PlaceTable).game.round;
		IDS.forEach((id, seat) => {
			const view = playerView(started, id).party;
			expect(view).toMatchObject({ kind: 'where-are-we', file: { name: 'Where Are We' }, seat });
			expect(view?.mine).toMatchObject({ card: { odd: seat === odd } });
			// The file lists every place; the rest of what the phone is told names none but its own.
			expect(JSON.stringify({ ...view, file: undefined }).includes(place)).toBe(seat !== odd);
			expect(view?.table).not.toHaveProperty('odd');
		});
	});

	it('plays a game of made-up answers, the true one on every phone but the guesser’s', () => {
		const r = open({ ...FOOLS_GOLD, id: 'tall-tales', name: 'Tall Tales' });
		const setup = { turns: 1, kind: 'all', packs: QUESTION_KINDS };
		const started = startParty(r, { setup, members: IDS }, 'g1', random, 0);
		const { question, guesser } = (started.party?.game?.state as BluffGame).turn;
		IDS.forEach((id, seat) => {
			const view = playerView(started, id).party;
			expect(view).toMatchObject({ kind: 'tall-tales', file: { name: 'Tall Tales' }, seat });
			const told = JSON.stringify({ ...view, file: undefined });
			expect(told.includes(question.answer)).toBe(seat !== guesser);
		});
	});

	it('plays a quick guessing game, its words from the host', () => {
		const r = open({ ...UNDER_YOUR_HAT, id: 'quick-quick', name: 'Quick Quick' });
		const setup = { list: 'own', ownWords: ['Moon'], seconds: 60 };
		const started = startParty(r, { setup, members: IDS }, 'g1', random, 0);
		const view = playerView(started, IDS[1]).party;
		expect(view).toMatchObject({ kind: 'quick-quick', file: { name: 'Quick Quick' }, seat: 1 });
		// No word is out before the first player is ready.
		expect(JSON.stringify(view)).not.toContain('Moon');
	});

	it('refuses a file that doesn’t read or is too long', () => {
		const empty = newRoom('hash');
		const refused = [
			{ ...file, election: undefined },
			{ ...file, setup: { ...file.setup, max: 1e9 } },
			{ ...file, about: 'x'.repeat(40_000) },
			{ ...BEFORE_SUNUP, id: 'long-night', night: {} },
			{ ...CROSSED_WIRES, id: 'odd-one', clues: undefined },
			'before-sunup',
			null
		];
		for (const sent of refused) expect(openParty(empty, sent)).toBe(empty);
	});

	it('keeps its game when the same file is opened again, and ends it for a changed one', () => {
		const r = startParty(open(file), { setup: undefined, members: IDS }, 'g1', random, 0);
		expect(openParty(r, structuredClone(file))).toBe(r);
		expect(openParty(r, { ...file, version: file.version + 1 }).party?.game).toBeUndefined();
	});
});

// Trevor, 2026-12-22: "We want video and Audio for all games", so a party game's players are in
// the room's call as a board game's are.
describe('the room’s call in a party game', () => {
	const hears = (room: RoomState, a: string, b: string) =>
		receives(newVoiceState(), rosterOf(room), a, b, 'audio');

	it('has everyone named in the lobby, each their own seat until the game gives one', () => {
		const r = join(lobby(), 'watcher')!;
		expect(partySeats(r)?.get('m1')).toEqual({});
		expect(seatsOf(r)).toEqual({ m0: 'm0', m1: 'm1', m2: 'm2', m3: 'm3', m4: 'm4', m5: 'm5' });
		expect(rosterOf(r).find((m) => m.memberId === 'm1')?.seated).toBe(true);
		expect(rosterOf(r).find((m) => m.memberId === 'watcher')?.seated).toBe(false);
		expect(hears(r, 'm0', 'm5')).toBe(true);
	});

	it('gives each player’s seat number once the game is on', () => {
		expect(seatsOf(started())).toEqual({ m0: '0', m1: '1', m2: '2', m3: '3', m4: '4', m5: '5' });
	});

	it('keeps the two rooms of Two Cabins out of each other’s hearing until the end', () => {
		const r = started();
		const rooms = (r.party!.game!.state as { rooms: number[] }).rooms;
		const other = rooms.findIndex((room) => room !== rooms[0]);
		const same = rooms.findIndex((room, i) => i > 0 && room === rooms[0]);
		expect(hears(r, 'm0', `m${other}`)).toBe(false);
		expect(hears(r, 'm0', `m${same}`)).toBe(true);
		const game = r.party!.game!;
		const done = {
			...r,
			party: { ...r.party!, game: { ...game, state: { ...(game.state as object), phase: 'done' } } }
		} as RoomState;
		expect(hears(done, 'm0', `m${other}`)).toBe(true);
	});

	it('is the board’s call again when the party closes', () => {
		expect(partySeats(closeParty(started()))).toBeUndefined();
	});

	it('has voice, video and chat all through, and no private messages', () => {
		for (const phase of ['day', 'night'] as const)
			expect(PARTY_COMMUNICATION[phase]).toEqual({
				voice: 'open',
				video: 'open',
				chat: 'open',
				private: 'none'
			});
	});
});
