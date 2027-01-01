import { describe, expect, it } from 'vitest';
import { DEFAULT_COMMUNICATION, STORYTELLER, type VoiceView } from '#lib/core/sync/room-voice.ts';
import type { PlayerName } from '#lib/core/data/index.ts';
import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
import {
	conversationsOf,
	happenedWords,
	latestFirst,
	lineWords,
	unreadCount,
	type ChatSource
} from './conversations.ts';

const line = (id: string, from: string, at: number): ChatLine => ({
	id,
	from,
	at,
	text: id,
	scope: 'town'
});

const view: VoiceView = {
	phase: 'day',
	rooms: [{ id: 'r1', name: 'Library' }],
	people: { r1: ['cal'] },
	here: 'town',
	communication: DEFAULT_COMMUNICATION
};

const source: ChatSource = {
	you: 'ann',
	view,
	names: { ann: 'Ann', ben: 'Ben', cal: 'Cal', dee: 'Dee' },
	chat: [line('a', 'ben', 10), line('b', 'ann', 11), line('c', 'dee', 12)],
	canChat: true,
	spectatorChat: [],
	canSpectatorChat: false,
	privateChats: { cal: [line('p', 'cal', 5)] },
	privateTo: ['ben', STORYTELLER]
};

describe('the chats a phone lists (Trevor, 2026-12-17: "chats are separate")', () => {
	it('lists where you are, then the Storyteller, then people by name', () => {
		const chats = conversationsOf(source);
		expect(chats.map((c) => [c.id, c.title, c.canSend])).toEqual([
			['room', 'Town', true],
			[STORYTELLER, 'Storyteller', true],
			['ben', 'Ben', true],
			// Messages from Cal stay, though the rules no longer let you write back.
			['cal', 'Cal', false]
		]);
	});

	it('shows the chats many read first, then whoever wrote last, then the rest in that order', () => {
		const chats = conversationsOf({ ...source, canSpectatorChat: true });
		expect(latestFirst(chats).map((c) => c.id)).toEqual([
			'room',
			'spectators',
			'cal',
			STORYTELLER,
			'ben'
		]);
	});

	it('counts what others said since you last read each chat', () => {
		expect(conversationsOf(source).find((c) => c.id === 'room')?.unread).toBe(2);
		expect(conversationsOf(source, { room: 10 }).find((c) => c.id === 'room')?.unread).toBe(1);
		expect(unreadCount(source, { room: 12 })).toBe(1);
	});

	it('mentions only people who read the chat: Town leaves out those in a room', () => {
		const room = conversationsOf(source)[0];
		expect(room.people).toEqual([STORYTELLER, 'ben', 'dee']);
		const library = conversationsOf({ ...source, view: { ...view, here: 'r1' } })[0];
		expect(library.title).toBe('Library');
		// The Storyteller stays in Town, and reads none of it.
		expect(library.people).toEqual(['cal', 'ben', 'dee']);
	});

	it('names a private talk, for those in it and a spectator who watches it', () => {
		const people = ['ann', 'ben'];
		const mine = { id: 'talk-1', people, since: 1, invited: [], asking: [] };
		const watched = { mayWatch: true as const, watching: 'talk-1', others: [mine] };
		for (const [you, talks] of [
			['ann', { mine }],
			['dee', watched]
		] as const) {
			const room = conversationsOf({
				...source,
				you,
				chat: [],
				view: { ...view, here: 'talk-1', talks }
			})[0];
			expect(room.title).toBe('Private talk');
			expect(room.people).toEqual(people.filter((id) => id !== you));
		}
	});

	it('has no room chat in a game without typed chat, and a spectators chat only for them', () => {
		const off = { ...DEFAULT_COMMUNICATION.day, chat: 'off' as const };
		const silent = { ...view, communication: { ...view.communication, day: off, night: off } };
		expect(conversationsOf({ ...source, view: silent, chat: [] }).map((c) => c.id)).not.toContain(
			'room'
		);
		expect(conversationsOf({ ...source, canSpectatorChat: true }).map((c) => c.id)).toContain(
			'spectators'
		);
	});

	it('names no Town and no Storyteller in a room that has none (a party game, the Room)', () => {
		const party = { ...source, noStoryteller: true, canSpectatorChat: true, privateTo: [] };
		const [room, spectators] = conversationsOf(party);
		expect([room.title, room.subtitle]).toEqual(['Room', 'Everyone in this room']);
		expect(room.people).toEqual(['ben', 'dee']);
		expect([spectators.subtitle, spectators.people]).toEqual(['Everyone watching', []]);
	});
});

describe('someone you blocked in a game (Trevor, 2026-12-25: "Covered, press to read")', () => {
	const blocked: ReadonlySet<string> = new Set(['ben']);
	const chat: ChatLine[] = [
		{ ...line('a', 'ben', 10), text: 'I am the Chef' },
		{ ...line('c', 'dee', 12), reactions: { '👍': ['ben', 'cal'] } },
		{ ...line('r', 'ben', 13), report: { picture: 'x', count: 1 } }
	];

	it('has their messages covered, never missing, and their reactions left out', () => {
		const [town] = conversationsOf({ ...source, chat, blocked });
		expect(town.lines.map((l) => [l.id, l.covered ?? false])).toEqual([
			['a', true],
			['c', false],
			// A reported picture is for the Storyteller to judge, whoever it is of.
			['r', false]
		]);
		expect(lineWords(town.lines[0])).toBe('You blocked this person');
		expect(town.lines[1].reactions).toEqual({ '👍': ['cal'] });
	});

	it('doesn’t count their messages as unread', () => {
		expect(unreadCount({ ...source, chat })).toBe(3);
		expect(unreadCount({ ...source, chat, blocked })).toBe(2);
	});

	it('covers a private chat with them too', () => {
		const privateChats = { ben: [line('p', 'ben', 5), line('q', 'ann', 6)] };
		const chats = conversationsOf({ ...source, privateChats, blocked });
		const withBen = chats.find((c) => c.id === 'ben')!;
		expect(withBen.lines.map((l) => !!l.covered)).toEqual([true, false]);
		expect(withBen.canSend).toBe(true);
	});
});

describe('someone follows a player (plan M235)', () => {
	const follow = { follower: 'dee', name: 'Dee', player: 'ben', since: 6, reads: [{ since: 6 }] };
	const said = (from: string, to: string, at: number): ChatLine => ({
		...line(`${from}${at}`, from, at),
		scope: 'private',
		to
	});
	const chats = {
		ben: [said('ann', 'ben', 5), said('ben', 'ann', 9)],
		cal: [said('cal', 'ann', 5)]
	};
	const list = (more: Partial<ChatSource>) =>
		conversationsOf({ ...source, privateChats: chats, ...more });
	const chat = (id: string, more: Partial<ChatSource>) => list(more).find((c) => c.id === id)!;
	const says = (id: string, more: Partial<ChatSource>) =>
		chat(id, more).lines.map((l) => (l.event ? happenedWords({ ...source, ...more }, l) : l.id));

	it('says so in every private chat with that player, where it started and ended', () => {
		const followLog = [follow];
		expect(chat('ben', { followLog }).subtitle).toMatch(/spectator reads it too/);
		expect(chat('cal', { followLog }).subtitle).toBe('Private');
		expect(says('ben', { followLog })).toEqual([
			'ann5',
			'Dee follows Ben, and reads this chat too',
			'ben9'
		]);
		expect(says('cal', { followLog })).toEqual(['cal5']);
		const over = [{ ...follow, until: 12, reads: [{ since: 6, until: 12 }] }];
		expect(chat('ben', { followLog: over }).subtitle).toBe('Private');
		expect(says('ben', { followLog: over }).at(-1)).toBe('Dee no longer reads this chat');
		// Nor does Dee read it while Ben keeps it to themselves.
		const kept = [{ ...follow, reads: undefined }];
		expect(chat('ben', { followLog: kept }).subtitle).toBe('Private');
		expect(says('ben', { followLog: kept })).toEqual(['ann5', 'ben9']);
		// It isn't a message to read.
		expect(chat('ben', { followLog }).unread).toBe(1);
	});

	it('leaves the words of a Storyteller who came as they are', () => {
		const came = { ...line('came', 'storyteller', 9), event: { kind: 'joined' as const } };
		expect(happenedWords(source, came)).toBe('came');
	});

	it('says so to that player in all of theirs', () => {
		const followLog = [{ ...follow, player: 'ann' }];
		for (const id of ['ben', 'cal'])
			expect(says(id, { followLog })).toContain('Dee follows you, and reads this chat too');
	});

	it('shows the follower that player’s chats from then on, to read only', () => {
		const shown = list({
			you: 'dee',
			privateChats: { cal: [said('cal', 'dee', 5)] },
			follows: { id: 'ben', name: 'Ben' as PlayerName, since: 6, reads: true },
			followedLines: [said('ben', 'ann', 9), said('ann', 'ben', 10), line('t', 'cal', 11)]
		});
		expect(shown.map((c) => [c.title, c.canSend, c.readAs, c.closed])).toEqual([
			['Town', false, 'ben', 'Only Ben can write here'],
			['Ann', false, 'ben', 'Only Ben can write here']
		]);
		expect(shown[1].lines.map((l) => l.id)).toEqual(['ben9', 'ann10']);
		// Town's from before is what this device had; a private one of its own waits.
		expect(shown[0].lines.map((l) => l.id)).toEqual(['t']);
	});

	it('shows the follower no private chat the player keeps, and the talk they came along to', () => {
		const shown = list({
			you: 'dee',
			view: {
				...view,
				here: 'talk-1',
				talks: {
					along: true,
					watching: 'talk-1',
					others: [{ id: 'talk-1', people: ['ben', 'cal'], since: 8 }]
				}
			},
			chat: [{ ...line('apart', 'cal', 10), scope: 'talk-1' }],
			privateChats: {},
			follows: { id: 'ben', name: 'Ben' as PlayerName, since: 6, reads: false },
			followedLines: [said('ann', 'ben', 9), line('t', 'cal', 7)]
		});
		expect(shown.map((c) => c.title)).toEqual(['Private talk']);
		expect(shown[0].lines.map((l) => l.id)).toEqual(['t', 'apart']);
	});
});
