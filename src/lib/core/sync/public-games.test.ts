import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { describe, expect, it } from 'vitest';
import type { PlayerName, Script } from '#lib/core/data/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import {
	filterPublicGames,
	gamesNow,
	hasFreeSeat,
	parseListing,
	parsePublicGamePath,
	publicGame,
	seatedCount,
	shownTags,
	sortPublicGames,
	type PublicGame,
	type PublicListing
} from './public-games.ts';
import type { PublicGameState } from './public-projection.ts';
import { newStoredRoom } from './room-state.ts';
import type { RoomState } from './room.ts';
import { WEREWOLF } from '#lib/core/testing/games/index.ts';

const NOW = 1_800_000_000_000;
const listing: PublicListing = {
	name: 'Friday night town',
	description: 'Relaxed, teaching as we go.',
	tags: ['teaching', 'casual'],
	players: 'new',
	language: 'en',
	talk: 'video'
};

describe('parseListing', () => {
	it('keeps a good listing, tags in their fixed order', () => {
		expect(parseListing({ ...listing, tags: ['casual', 'teaching'] }, NOW)).toEqual(listing);
	});

	it('takes who a game is for as one choice, Everyone when left out', () => {
		const { players: _left, ...older } = listing;
		void _left;
		expect(parseListing(older, NOW)?.players).toBe('everyone');
		expect(parseListing({ ...listing, players: 'experienced' }, NOW)?.players).toBe('experienced');
		expect(parseListing({ ...listing, players: 'pros' }, NOW)).toBeUndefined();
	});

	it('trims the name and description', () => {
		expect(parseListing({ ...listing, name: '  Town  ', description: ' Hi ' }, NOW)).toMatchObject({
			name: 'Town',
			description: 'Hi'
		});
	});

	it('refuses a missing or too long name, an unknown tag, language or talk', () => {
		for (const bad of [
			{ ...listing, name: ' ' },
			{ ...listing, name: 'x'.repeat(61) },
			{ ...listing, description: 'x'.repeat(401) },
			{ ...listing, tags: ['spicy'] },
			{ ...listing, tags: ['beginners'] },
			{ ...listing, language: 'xx' },
			{ ...listing, talk: 'text' },
			{ ...listing, seats: 0 },
			{ ...listing, seats: 2.5 },
			{ ...listing, startsAt: NOW + 8 * 24 * 60 * 60 * 1000 },
			null,
			'listing'
		])
			expect(parseListing(bad, NOW)).toBeUndefined();
	});

	it('keeps a start time ahead, and reads one already passed as now', () => {
		expect(parseListing({ ...listing, startsAt: NOW + 600_000 }, NOW)?.startsAt).toBe(
			NOW + 600_000
		);
		expect(parseListing({ ...listing, startsAt: NOW - 1 }, NOW)).not.toHaveProperty('startsAt');
	});

	// Plan M128 (Trevor, 2026-12-18): a host may set rules players accept before joining.
	it('keeps rules with their date, and refuses rules that are empty or too long', () => {
		const rules = { text: ' Be kind. ', template: 'short' };
		expect(parseListing({ ...listing, rules: { ...rules, at: 5 } }, NOW)?.rules).toEqual({
			text: 'Be kind.',
			template: 'short',
			at: 5
		});
		expect(parseListing({ ...listing, rules }, NOW)?.rules?.at).toBe(NOW);
		for (const bad of [{ text: ' ' }, { text: 'x'.repeat(4001) }, 'Be kind.'])
			expect(parseListing({ ...listing, rules: bad }, NOW)).toBeUndefined();
		expect(parseListing({ ...listing, rules: { text: 'Hi', template: 'x' } }, NOW)?.rules).toEqual({
			text: 'Hi',
			at: NOW
		});
	});
});

describe('parsePublicGamePath', () => {
	it('reads a listed game and its ping', () => {
		expect(parsePublicGamePath('/api/public-games/482913')).toEqual({
			code: '482913',
			ping: false
		});
		expect(parsePublicGamePath('/api/public-games/482913/ping')).toEqual({
			code: '482913',
			ping: true
		});
		expect(parsePublicGamePath('/api/public-games/48291')).toBeUndefined();
		expect(parsePublicGamePath('/api/public-games')).toBeUndefined();
	});
});

function seatedRoom(seats: number, seated: string[]): RoomState {
	const room = newStoredRoom('a'.repeat(64));
	const ids = Array.from({ length: seats }, (_, i) => `s${i + 1}` as SeatId);
	room.public = {
		seats: ids.map((seatId, i) => ({
			seatId,
			seatNumber: i + 1,
			dead: false,
			...(seated[i] ? { playerName: seated[i] as PlayerName } : {})
		})),
		corner: { rules: [] }
	} as unknown as PublicGameState;
	room.members = seated.map((name, i) => ({ memberId: `m${i}`, name, seatId: ids[i] }));
	return room;
}

describe('publicGame', () => {
	const script = { meta: { name: 'First Round' }, entries: [] } as unknown as Script;

	it('shows the board’s seats live, with who sits in them', () => {
		const game = publicGame('482913', seatedRoom(5, ['Ana', 'Ben']), script, listing, {
			host: 'mira',
			country: 'US'
		});
		expect(game).toMatchObject({
			code: '482913',
			script: 'First Round',
			host: 'mira',
			country: 'US',
			game: { id: MAIN_GAME.id, host: 'Storyteller' }
		});
		expect(game.seats).toEqual(['Ana', 'Ben', null, null, null]);
		expect(seatedCount(game)).toBe(2);
		expect(hasFreeSeat(game)).toBe(true);
	});

	// Trevor, 2027-01-02: the Room may be public before anyone chooses a game.
	it('names no game, seat or person while the Room waits to choose one, and can be joined', () => {
		const room = newStoredRoom('a'.repeat(64));
		room.lobby = { open: true } as RoomState['lobby'];
		room.members = [{ memberId: 'm0', name: 'Ana' }];
		const game = publicGame('482913', room, undefined, listing, {});
		expect(game).not.toHaveProperty('game');
		expect(game.seats).toEqual([]);
		expect(JSON.stringify(game)).not.toContain('Ana');
		expect(hasFreeSeat(game)).toBe(true);
		expect(filterPublicGames([game], { game: MAIN_GAME.id })).toEqual([]);
	});

	it('names a game the app runs, whose seats are its players once it starts', () => {
		const room = newStoredRoom('a'.repeat(64));
		room.members = ['Ana', 'Ben'].map((name, i) => ({ memberId: `m${i}`, name }));
		room.party = { kind: 'imposter', file: { name: 'Imposter' } } as unknown as RoomState['party'];
		const gathering = publicGame('482913', room, undefined, listing, {});
		expect(gathering.game).toEqual({ id: 'imposter', name: 'Imposter' });
		expect(gathering.seats).toEqual([]);
		expect(hasFreeSeat(gathering)).toBe(true);
		room.party!.game = { gameId: 'g', members: ['m1', 'm0'], state: {} };
		const begun = publicGame('482913', room, undefined, listing, {});
		expect(begun.seats).toEqual(['Ben', 'Ana']);
		expect(hasFreeSeat(begun)).toBe(false);
	});

	it('uses the planned seats until the board has its own', () => {
		const room = newStoredRoom('a'.repeat(64));
		expect(publicGame('482913', room, undefined, { ...listing, seats: 8 }, {}).seats).toHaveLength(
			8
		);
	});

	it('says the game is playing once it has begun, and has no free seat then', () => {
		const room = seatedRoom(5, ['Ana']);
		room.public!.corner = { rules: [], phase: { kind: 'day', number: 2 } };
		const game = publicGame('482913', room, script, listing, {});
		expect(game.playing).toEqual({ kind: 'day', number: 2 });
		expect(hasFreeSeat(game)).toBe(false);
	});

	it('marks homebrew characters from the script itself', () => {
		const room = seatedRoom(5, []);
		expect(publicGame('482913', room, script, listing, {})).not.toHaveProperty('homebrew');
		const custom = {
			...script,
			entries: [{ kind: 'custom', character: { id: 'baker' } }]
		} as unknown as Script;
		expect(publicGame('482913', room, custom, listing, {}).homebrew).toBe(true);
	});

	it('marks a slow game from the table itself, ahead of its other tags', () => {
		const room = seatedRoom(5, []);
		expect(publicGame('482913', room, script, listing, {})).not.toHaveProperty('slow');
		room.public!.slow = { days: 2, nights: 1 };
		const game = publicGame('482913', room, script, { ...listing, players: 'new' }, {});
		expect(game.slow).toBe(true);
		expect(shownTags(game).slice(0, 2)).toEqual(['slow', 'new']);
	});

	it('reads a listing kept by an older build: tags it no longer knows as none', () => {
		const older = { ...listing, tags: ['beginners', 'teaching'] } as unknown as PublicListing;
		delete (older as Partial<PublicListing>).players;
		const game = publicGame('482913', seatedRoom(5, []), script, older, {});
		expect(game.listing.tags).toEqual(['teaching']);
		expect(game.listing.players).toBe('everyone');
	});

	it('says when the room keeps out spectators, and nothing when it welcomes them', () => {
		const room = seatedRoom(5, ['Ana']);
		expect(publicGame('482913', room, script, listing, {})).not.toHaveProperty('noSpectators');
		room.noSpectators = true;
		expect(publicGame('482913', room, script, listing, {}).noSpectators).toBe(true);
	});

	it('names a werewolf game’s host by its own word', () => {
		const werewolf = {
			meta: { name: 'Classic', game: WEREWOLF },
			entries: []
		} as unknown as Script;
		const game = publicGame('482913', seatedRoom(5, []), werewolf, listing, {});
		expect(game.game).toEqual({ id: WEREWOLF.id, name: 'Werewolf', host: 'Moderator' });
	});
});

describe('filter and sort', () => {
	const make = (code: string, over: Partial<PublicGame> = {}, l: Partial<PublicListing> = {}) =>
		({
			code,
			listing: { ...listing, tags: [], players: 'everyone', ...l },
			game: { id: MAIN_GAME.id, name: MAIN_GAME.name, host: 'Storyteller' },
			seats: ['Ana', null],
			...over
		}) as PublicGame;
	const games = [
		make('111111', { script: 'Bad Blood' }, { startsAt: NOW + 60_000, language: 'de' }),
		make('222222', { playing: { kind: 'night', number: 1 } }),
		make(
			'333333',
			{ game: { id: 'werewolf', name: 'Werewolf', host: 'Moderator' } },
			{ tags: ['casual'] }
		),
		make('444444', { seats: ['Ana', 'Ben'] })
	];

	it('searches every word in the name, code, script, host and description', () => {
		expect(filterPublicGames(games, { search: 'blood bad' }).map((g) => g.code)).toEqual([
			'111111'
		]);
		expect(filterPublicGames(games, { search: '3333' }).map((g) => g.code)).toEqual(['333333']);
	});

	it('filters by game, language, free seat and tags', () => {
		expect(filterPublicGames(games, { game: 'werewolf' }).map((g) => g.code)).toEqual(['333333']);
		expect(filterPublicGames(games, { language: 'de' }).map((g) => g.code)).toEqual(['111111']);
		expect(filterPublicGames(games, { freeSeat: true }).map((g) => g.code)).toEqual([
			'111111',
			'333333'
		]);
		expect(filterPublicGames(games, { tags: ['casual'] }).map((g) => g.code)).toEqual(['333333']);
		// Any ticked tag keeps a game, as the laptop's table filter does.
		expect(
			filterPublicGames(games, { tags: ['casual', 'experienced'] }).map((g) => g.code)
		).toEqual(['333333']);
		expect(filterPublicGames(games, { tags: [] })).toHaveLength(games.length);
	});

	it('gives Home the games with a seat to take that start within the hour, soonest first', () => {
		const later = make('555555', {}, { startsAt: NOW + 3 * 3_600_000 });
		const more = [make('666666'), make('777777')];
		expect(gamesNow([...games, later], NOW).map((g) => g.code)).toEqual(['333333', '111111']);
		expect(gamesNow([...games, later, ...more], NOW)).toHaveLength(3);
	});

	it('shows who a game is for first, then its tags, then homebrew, and finds them by their words', () => {
		const game = make('555555', { homebrew: true }, { players: 'new', tags: ['recorded'] });
		expect(shownTags(game)).toEqual(['new', 'recorded', 'homebrew']);
		expect(shownTags(games[0])).toEqual([]);
		const all = [...games, game];
		expect(filterPublicGames(all, { tags: ['homebrew'] }).map((g) => g.code)).toEqual(['555555']);
		expect(filterPublicGames(all, { tags: ['new'] }).map((g) => g.code)).toEqual(['555555']);
		const words = (tag: string) => (tag === 'recorded' ? 'Recorded or streamed' : '');
		expect(filterPublicGames(all, { search: 'streamed' }, words).map((g) => g.code)).toEqual([
			'555555'
		]);
	});

	it('puts games starting now first, then later starts, then games in play', () => {
		expect(sortPublicGames(games, NOW).map((g) => g.code)).toEqual([
			'333333',
			'444444',
			'111111',
			'222222'
		]);
	});
});
