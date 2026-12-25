/**
 * Achievements over game records. Rules sources:
 * - https://wiki.bloodontheclocktower.com/Saint (executing the Saint ends the game, so a game
 *   can end by the Saint's own win condition, end reason `character:saint`)
 * - https://wiki.bloodontheclocktower.com/Djinn (a Fabled: in play for the whole table, never a
 *   player's character)
 * - https://wiki.bloodontheclocktower.com/Traveller (Travellers are not counted as players)
 * - https://wiki.bloodontheclocktower.com/Scarlet_Woman (becomes the Demon mid-game, so a seat
 *   can start as one character and end as another)
 */
import { describe, expect, it } from 'vitest';
import type { CharacterId, CharacterType } from '#lib/core/data/index.ts';
import { GAME_RECORD_VERSION, type GameRecord } from '#lib/core/stats/index.ts';
import { tableRecord } from '#lib/core/stats/table-record.ts';
import { earned, progress } from './engine.ts';
import type { Achievement, AchievementSet, Check, TakenPart } from './types.ts';

const TYPES: Record<CharacterId, CharacterType> = {
	teaLady: 'townsfolk',
	empath: 'townsfolk',
	chef: 'townsfolk',
	saint: 'outsider',
	scarletwoman: 'minion',
	imp: 'demon',
	beggar: 'traveller',
	djinn: 'fabled'
};

/** A finished game: each seat as [start, end] characters; seat ids are s0, s1, … */
function game(
	n: number,
	seats: [CharacterId, CharacterId?][],
	extra: Partial<GameRecord> = {}
): GameRecord {
	const ids = new Set(seats.flat().filter((id) => id !== undefined));
	return {
		recordVersion: GAME_RECORD_VERSION,
		gameId: `g${n}`,
		game: 'botc',
		role: 'player',
		createdAt: n * 1000,
		endedAt: n * 1000 + 500,
		script: { name: 'Test Brewing' },
		finalThree: false,
		days: 3,
		seats: seats.map(([start, end], i) => ({
			seatId: `s${i}`,
			start: { characterId: start },
			end: { characterId: end ?? start },
			dead: false
		})),
		ruleCharacters: [],
		dayLog: [],
		characters: Object.fromEntries(
			[...ids, ...(extra.ruleCharacters ?? [])].map((id) => [id, { name: id, type: TYPES[id] }])
		),
		...extra
	};
}

const table: [CharacterId, CharacterId?][] = [
	['teaLady'],
	['empath'],
	['chef'],
	['saint'],
	['scarletwoman', 'imp'],
	['imp']
];

/** A Clocktower set of these achievements. */
const set = (...achievements: Achievement[]): AchievementSet => ({
	id: 'set',
	name: 'Set',
	game: 'botc',
	achievements
});
const one = (id: string, check: Check): Achievement => ({ id, name: id, check });

describe('earned', () => {
	it('earns "played as" from the seat’s first or last character, never another seat’s', () => {
		const asImp = set(one('as-imp', { kind: 'playedAs', character: 'imp' }));
		// The Scarlet Woman became the Imp (seat s4).
		expect(earned(asImp, [{ record: game(1, table), seatId: 's4' }])).toEqual([
			{ id: 'as-imp', earnedAt: 1500 }
		]);
		expect(earned(asImp, [{ record: game(1, table), seatId: 's1' }])).toEqual([]);
	});

	it('dates a count by the game that completed it, in the order games ended', () => {
		const three = one('games-3', { kind: 'gamesPlayed', count: 3, as: 'player' });
		const games: TakenPart[] = [4, 1, 2].map((n) => ({ record: game(n, table), seatId: 's0' }));
		expect(earned(set(three), games)).toEqual([{ id: 'games-3', earnedAt: 4500 }]);
		expect(progress(set(three), three, games.slice(0, 2))).toEqual({ have: 2, need: 3 });
	});

	it('counts Storyteller games apart from games played', () => {
		const told = set(one('told-1', { kind: 'gamesPlayed', count: 1, as: 'storyteller' }));
		expect(earned(told, [{ record: game(1, table), seatId: 's0' }])).toEqual([]);
		expect(earned(told, [{ record: { ...game(1, table), role: 'storyteller' } }])).toHaveLength(1);
	});

	it('rewards being there for a Saint’s execution, whoever the player was', () => {
		const sawSaint = set(
			one('saw-saint', { kind: 'inGame', where: { endReason: 'character:saint' } })
		);
		const record = game(1, table, { endReason: 'character:saint' });
		expect(earned(sawSaint, [{ record, seatId: 's1' }])).toHaveLength(1);
		expect(earned(sawSaint, [{ record: game(2, table), seatId: 's1' }])).toEqual([]);
	});

	it('reads Fabled in play and player counts without Travellers', () => {
		const bigDjinn = set(
			one('big-djinn', { kind: 'inGame', where: { ruleCharacter: 'djinn', minPlayers: 6 } })
		);
		const withDjinn = game(1, table, { ruleCharacters: ['djinn'] });
		expect(earned(bigDjinn, [{ record: withDjinn, seatId: 's0' }])).toHaveLength(1);
		// Six seats, but one is a Traveller: five players.
		const traveller = game(2, [...table.slice(0, 5), ['beggar']], { ruleCharacters: ['djinn'] });
		expect(earned(bigDjinn, [{ record: traveller, seatId: 's0' }])).toEqual([]);
	});

	it('counts only games of the set’s own game', () => {
		const first = one('first', { kind: 'gamesPlayed', count: 1 });
		const werewolf = { ...game(1, table), game: 'werewolf' };
		expect(earned(set(first), [{ record: werewolf, seatId: 's0' }])).toEqual([]);
		expect(
			earned({ ...set(first), game: 'werewolf' }, [{ record: werewolf, seatId: 's0' }])
		).toHaveLength(1);
	});

	it('reads the team a seat was on, and whether that team won', () => {
		const seats = (alignment: string) => ({
			...game(1, table, { winner: 'evil' }),
			seats: [
				{
					seatId: 's0',
					start: { characterId: 'imp', alignment },
					end: { characterId: 'imp', alignment },
					dead: false
				}
			]
		});
		const evilWon = set(one('evil-won', { kind: 'playedTeam', team: 'evil', won: true }));
		expect(earned(evilWon, [{ record: seats('evil'), seatId: 's0' }])).toHaveLength(1);
		expect(earned(evilWon, [{ record: seats('good'), seatId: 's0' }])).toEqual([]);
	});
});

describe('a game played without a board', () => {
	// Its roles are kept as `<game>/<role>`, typed by their team (`stats/table-record.ts`).
	const record = tableRecord(
		{
			game: 'crooked-council',
			winner: 'outlaw',
			seats: [
				{ name: 'Ana', role: 'kingpin', roleName: 'The Kingpin', team: 'outlaw', won: true },
				{ name: 'Ben', role: 'settler', roleName: 'Settler', team: 'settler', won: false }
			],
			rounds: 5
		},
		{ gameId: 'c1', createdAt: 1, endedAt: 2 }
	);
	const got = (check: Check, seatId: string) =>
		earned(
			{
				id: 'council',
				name: 'Council',
				game: 'crooked-council',
				achievements: [{ id: 'a', name: 'A', check }]
			},
			[{ record, seatId }]
		).length;

	it('counts the role a set names by its own id', () => {
		expect(got({ kind: 'playedAs', character: 'kingpin' }, '0')).toBe(1);
		expect(got({ kind: 'playedAs', character: 'kingpin' }, '1')).toBe(0);
		expect(got({ kind: 'playedType', type: 'kingpin', won: true }, '0')).toBe(1);
		expect(got({ kind: 'playedType', type: 'settler', won: true }, '1')).toBe(0);
	});

	it('counts a game that moved to the Workshop, for a set that names it by its old id', () => {
		const moved = { ...record, game: 'wildheart-crooked-council' };
		const set = {
			id: 'council',
			name: 'Council',
			game: 'crooked-council',
			achievements: [{ id: 'a', name: 'A', check: { kind: 'gamesPlayed' as const, count: 2 } }]
		};
		const games = [record, moved].map((played) => ({ record: played, seatId: '0' }));
		expect(earned(set, games)).toHaveLength(1);
	});
});
