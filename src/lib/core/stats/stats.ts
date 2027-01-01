/**
 * Stats over game records, for History (Trevor, 2026-10-16). Pure: History's tables sort and
 * filter what these return.
 *
 * - A game is *decided* when its winning team was recorded; win rates count decided games only.
 * - A character's games are those a player started as it (their true character at the first
 *   Dawn); it won when that player's team at the end was the winning team.
 * - Players, and Storytellers, are matched by name, ignoring case and surrounding spaces.
 * - Player counts leave out Travellers, as the setup table does
 *   (https://wiki.bloodontheclocktower.com/Traveller).
 */
import type { Alignment, CharacterId, CharacterName, CharacterType } from '#lib/core/data/index.ts';
import { rulesetById } from '#lib/core/data/ruleset/index.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { joinsGame } from '#lib/core/data/ruleset/ports.ts';
import { isAlternateEnd } from '#lib/core/rules/game-end/saved-end-reason.ts';
import type { GameId } from '#lib/core/model/index.ts';
import type { GameRecord, RecordSeat } from './record.ts';

/** Counts by alignment: good and evil always, and any other team a game has. */
export interface TeamCounts {
	good: number;
	evil: number;
	[alignment: string]: number;
}

export interface Summary {
	games: number;
	/** Games won by each team; the rest had no winner recorded. */
	wins: TeamCounts;
	/** Decided games won some other way than the usual ends (`isAlternateEnd`): a character's own win condition. */
	alternateWins: number;
	/** Games that reached the final 3, and the winners of those that were decided. */
	finalThree: { games: number; wins: TeamCounts };
	/** Undefined with no games. */
	averageDays?: number;
	averagePlayers?: number;
}

export interface ScriptStats {
	/** The script's name and author, which together tell scripts apart. */
	key: string;
	name?: string;
	author?: string;
	games: number;
	wins: TeamCounts;
	lastPlayed: number;
	/** Its games, most recent first: players' feedback is kept per game (ratings by script). */
	gameIds: GameId[];
}

/** One game's games (Blood on the Clocktower, Werewolf), for History's By game table. */
export interface GameStats {
	/** The game's ruleset id (`GameRecord.game`). */
	game: string;
	games: number;
	wins: TeamCounts;
	/** Games with a recorded winner. */
	decided: number;
	lastPlayed: number;
}

export interface CharacterStats {
	characterId: CharacterId;
	name: CharacterName;
	/** Its character type, or its team in a game with no types (`GameRecord.characters`). */
	type: CharacterType | string;
	games: number;
	decided: number;
	wins: number;
}

export interface PlayerStats {
	/** The name as first written, most recent game first. */
	name: string;
	games: number;
	/** Games they ended on each team. */
	teams: TeamCounts;
	decided: number;
	wins: number;
	deaths: number;
	/** The game they played most (`GameRecord.game`); the most recent of those tied. */
	mostPlayed: string;
}

/** Games by who ran them; games with no Storyteller named share one row with no name. */
export interface StorytellerStats {
	key: string;
	/** The name as first written, most recent game first. */
	name?: string;
	games: number;
	wins: TeamCounts;
}

export interface HistoryStats {
	summary: Summary;
	/** Each game played, most recently played first. */
	games: GameStats[];
	scripts: ScriptStats[];
	storytellers: StorytellerStats[];
	characters: CharacterStats[];
	players: PlayerStats[];
}

/** Whether the seat's character joined beyond the table, as Clocktower's Travellers do. */
const joined = (record: GameRecord, seat: RecordSeat): boolean => {
	const id = (seat.start ?? seat.end)?.characterId;
	const type = id === undefined ? undefined : record.characters[id]?.type;
	return joinsGame(rulesetById(record.game) ?? MAIN_GAME, type);
};

/** Players in the game, not counting those who joined beyond the table. */
export function playerCount(record: GameRecord): number {
	return record.seats.filter((seat) => !joined(record, seat)).length;
}

const average = (values: number[]): number | undefined =>
	values.length === 0 ? undefined : values.reduce((a, b) => a + b, 0) / values.length;

/** Whether a seat won: it's one of `winners`, else its team is the one that won. */
export const seatWon = (
	record: GameRecord,
	seat: RecordSeat,
	alignment: Alignment | undefined
): boolean =>
	record.winners
		? record.winners.includes(seat.seatId)
		: record.winner !== undefined && alignment === record.winner;

/** Whether the game's winners are known: a team or the players who won were recorded. */
export const isDecided = (record: GameRecord): boolean =>
	record.winner !== undefined || record.winners !== undefined;

const scriptKey = (script: GameRecord['script']): string =>
	`${script.name ?? ''}\u0000${script.author ?? ''}`;

export const playerKey = (name: string): string => name.trim().toLocaleLowerCase();

/** Stats over `records`, most recent first where order matters. */
export function historyStats(records: readonly GameRecord[]): HistoryStats {
	const sorted = [...records].sort((a, b) => b.endedAt - a.endedAt);
	const wins: TeamCounts = { good: 0, evil: 0 };
	let alternateWins = 0;
	const finalThree: { games: number; wins: TeamCounts } = { games: 0, wins: { good: 0, evil: 0 } };
	const scripts = new Map<string, ScriptStats>();
	const characters = new Map<CharacterId, CharacterStats>();
	const players = new Map<string, PlayerStats>();
	const storytellers = new Map<string, StorytellerStats>();
	const games = new Map<string, GameStats>();
	/** Each player's games per game, to find the one they played most. */
	const playedBy = new Map<string, Map<string, number>>();

	for (const record of sorted) {
		if (record.winner) wins[record.winner] = (wins[record.winner] ?? 0) + 1;
		if (record.winner && isAlternateEnd(record.endReason)) alternateWins++;
		if (record.finalThree) {
			finalThree.games++;
			if (record.winner) finalThree.wins[record.winner] = (finalThree.wins[record.winner] ?? 0) + 1;
		}

		let played = games.get(record.game);
		if (!played) {
			played = {
				game: record.game,
				games: 0,
				wins: { good: 0, evil: 0 },
				decided: 0,
				lastPlayed: record.endedAt
			};
			games.set(record.game, played);
		}
		played.games++;
		if (isDecided(record)) played.decided++;
		if (record.winner) {
			played.wins[record.winner] = (played.wins[record.winner] ?? 0) + 1;
		}

		const key = scriptKey(record.script);
		let script = scripts.get(key);
		if (!script) {
			script = {
				key,
				games: 0,
				wins: { good: 0, evil: 0 },
				lastPlayed: record.endedAt,
				gameIds: []
			};
			if (record.script.name) script.name = record.script.name;
			if (record.script.author) script.author = record.script.author;
			scripts.set(key, script);
		}
		script.games++;
		script.gameIds.push(record.gameId);
		if (record.winner) script.wins[record.winner] = (script.wins[record.winner] ?? 0) + 1;

		const runBy = record.storyteller?.trim();
		const storytellerKey = runBy ? playerKey(runBy) : '';
		let storyteller = storytellers.get(storytellerKey);
		if (!storyteller) {
			storyteller = { key: storytellerKey, games: 0, wins: { good: 0, evil: 0 } };
			if (runBy) storyteller.name = runBy;
			storytellers.set(storytellerKey, storyteller);
		}
		storyteller.games++;
		if (record.winner) storyteller.wins[record.winner] = (storyteller.wins[record.winner] ?? 0) + 1;

		for (const seat of record.seats) {
			const team = seat.end?.alignment ?? seat.start?.alignment;
			if (seat.start) {
				const id = seat.start.characterId;
				const known = record.characters[id];
				let character = characters.get(id);
				if (!character) {
					character = {
						characterId: id,
						name: known?.name ?? (id as CharacterName),
						type: known?.type ?? 'townsfolk',
						games: 0,
						decided: 0,
						wins: 0
					};
					characters.set(id, character);
				}
				character.games++;
				if (isDecided(record)) character.decided++;
				if (seatWon(record, seat, team)) character.wins++;
			}

			const name = seat.playerName?.trim();
			if (!name) continue;
			let player = players.get(playerKey(name));
			if (!player) {
				player = {
					name,
					games: 0,
					teams: { good: 0, evil: 0 },
					decided: 0,
					wins: 0,
					deaths: 0,
					mostPlayed: record.game
				};
				players.set(playerKey(name), player);
			}
			const counts = playedBy.get(playerKey(name)) ?? new Map<string, number>();
			counts.set(record.game, (counts.get(record.game) ?? 0) + 1);
			playedBy.set(playerKey(name), counts);
			// Most recent first, so a game only takes over with strictly more games.
			if ((counts.get(record.game) ?? 0) > (counts.get(player.mostPlayed) ?? 0)) {
				player.mostPlayed = record.game;
			}
			player.games++;
			if (team) player.teams[team] = (player.teams[team] ?? 0) + 1;
			if (record.winners || (record.winner && team)) player.decided++;
			if (seatWon(record, seat, team)) player.wins++;
			if (seat.dead) player.deaths++;
		}
	}

	return {
		summary: {
			games: sorted.length,
			wins,
			alternateWins,
			finalThree,
			averageDays: average(sorted.map((r) => r.days)),
			averagePlayers: average(sorted.map(playerCount))
		},
		games: [...games.values()],
		scripts: [...scripts.values()],
		storytellers: [...storytellers.values()],
		characters: [...characters.values()],
		players: [...players.values()]
	};
}

/** A win rate from 0 to 1; undefined when nothing was decided. */
export function winRate(wins: number, decided: number): number | undefined {
	return decided === 0 ? undefined : wins / decided;
}
