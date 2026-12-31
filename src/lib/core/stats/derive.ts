/**
 * Works out a finished game's record from its saved event log (Trevor, 2026-10-16). The log
 * holds everything, so games ended before records existed get one too, and reopening and
 * editing a game changes its record.
 */
import type { Alignment, CharacterId, GameData } from '#lib/core/data/index.ts';
import { countsWhenFewLive } from '#lib/core/model/late-players.ts';
import { ruleCharacterIds } from '#lib/core/model/selectors.ts';
import { applyEvent, type SavedGame } from '#lib/core/engine/index.ts';
import {
	alignmentOf,
	characterLookup,
	inPlay,
	isAliveForWin,
	trueCharacter,
	type CharacterLookup,
	type DayLog,
	type Game,
	type SeatId
} from '#lib/core/model/index.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { finalAlive } from '#lib/core/data/ruleset/ports.ts';
import { detectedEndReason } from '#lib/core/rules/game-end/end-reason.ts';
import type { EndReason } from '#lib/core/rules/game-end/saved-end-reason.ts';
import {
	GAME_RECORD_VERSION,
	type GameRecord,
	type RecordCharacter,
	type RecordDay,
	type RecordRole
} from './record.ts';
import { appliedEntries } from '#lib/core/engine/applied-entries.ts';

/** What ending the game recorded on this device (`endedGames` in the grimoire). */
export interface GameEnding {
	endedAt: number;
	winner?: Alignment;
	/** How it was won, as End game saved it; games ended before it was asked have none. */
	reason?: EndReason;
}

function snapshot(game: Game, characters: CharacterLookup): Map<SeatId, RecordCharacter> {
	const out = new Map<SeatId, RecordCharacter>();
	for (const seatId of game.seating) {
		const characterId = trueCharacter(game, seatId, characters);
		if (characterId === undefined) continue;
		const alignment = alignmentOf(game, seatId);
		out.set(seatId, alignment ? { characterId, alignment } : { characterId });
	}
	return out;
}

function aliveCount(full: Game, characters: CharacterLookup): number {
	const game = inPlay(full);
	return game.seating.filter(
		(id) => isAliveForWin(game, id) && countsWhenFewLive(game, id, characters)
	).length;
}

function recordDay(log: DayLog, day: number): RecordDay {
	const record: RecordDay = { day, nominations: 0, executed: [], exiled: [] };
	for (const entry of log.entries) {
		if (entry.kind === 'nomination') record.nominations++;
		else if (entry.kind === 'execution') record.executed.push(entry.seatId);
		else if (entry.kind === 'exile') record.exiled.push(entry.seatId);
	}
	return record;
}

/**
 * The record of a game saved on this device. Starting characters are taken at the first
 * Dawn (or at the end, if the game ended during the first night), and use the player's true
 * character, so the Drunk counts as the Drunk (`trueCharacter`).
 */
export function deriveGameRecord(
	saved: SavedGame,
	ending: GameEnding,
	data: Pick<GameData, 'characters'>,
	role: RecordRole = 'storyteller'
): GameRecord {
	let game: Game | undefined;
	let start: Map<SeatId, RecordCharacter> | undefined;
	const diedOnDay = new Map<SeatId, number>();
	// Every character and alignment each seat had from the first Dawn, in order.
	const held = new Map<SeatId, RecordCharacter[]>();
	const hold = (now: Map<SeatId, RecordCharacter>) => {
		for (const [seatId, c] of now) {
			const list = held.get(seatId) ?? [];
			const last = list.at(-1);
			if (last?.characterId !== c.characterId || last?.alignment !== c.alignment) {
				held.set(seatId, [...list, c]);
			}
		}
	};
	let finalThree = false;
	let finalCount: number | undefined;
	let lookup: { script: Game['script']; characters: CharacterLookup } | undefined;
	const charactersOf = (g: Game) => {
		if (lookup?.script !== g.script)
			lookup = { script: g.script, characters: characterLookup(data, g.script) };
		return lookup.characters;
	};
	for (const entry of appliedEntries(saved.log)) {
		for (const event of entry.events) {
			if (event.type === 'DayStarted' && game && !start) {
				start = snapshot(game, characterLookup(data, game.script));
				hold(start);
			}
			game = applyEvent(game, event);
			if (event.type === 'DeathSet') {
				if (event.dead) diedOnDay.set(event.seatId, game.pastDays.length);
				else diedOnDay.delete(event.seatId);
			}
		}
		if (game && start) hold(snapshot(game, charactersOf(game)));
		// After each step, so deaths in one step (a night's kills) count together.
		if (game && start && !finalThree) {
			finalCount ??= finalAlive(rulesetOf(game.script));
			finalThree = finalCount !== undefined && aliveCount(game, charactersOf(game)) === finalCount;
		}
	}
	if (!game) throw new Error('the log has no GameCreated entry');

	const characters = characterLookup(data, game.script);
	const end = snapshot(game, characters);
	start ??= end;
	hold(end);

	const mentioned = new Set<CharacterId>(ruleCharacterIds(game));
	for (const c of [...start.values(), ...end.values(), ...[...held.values()].flat()]) {
		mentioned.add(c.characterId);
	}
	const named: GameRecord['characters'] = {};
	for (const id of mentioned) {
		const character = characters.get(id);
		if (character) named[id] = { name: character.name, type: character.type };
	}

	const days = game.pastDays.length;
	const record: GameRecord = {
		recordVersion: GAME_RECORD_VERSION,
		gameId: game.gameId,
		game: rulesetOf(game.script).id,
		role,
		createdAt: game.createdAt,
		endedAt: ending.endedAt,
		script: {},
		finalThree,
		days,
		seats: game.seating.map((seatId) => {
			const seat = game.seats[seatId];
			return {
				seatId,
				...(seat.playerName ? { playerName: seat.playerName } : {}),
				...(start.has(seatId) ? { start: start.get(seatId) } : {}),
				...(end.has(seatId) ? { end: end.get(seatId) } : {}),
				...((held.get(seatId)?.length ?? 0) > 1 ? { held: held.get(seatId) } : {}),
				dead: seat.dead,
				...(seat.dead && seat.deathCause ? { deathCause: seat.deathCause } : {}),
				...(seat.dead && diedOnDay.has(seatId) ? { diedOnDay: diedOnDay.get(seatId) } : {})
			};
		}),
		ruleCharacters: [...ruleCharacterIds(game)],
		dayLog: [...game.pastDays, game.today].map((log, day) => recordDay(log, day)),
		characters: named
	};
	if (game.script.meta?.name) record.script.name = game.script.meta.name;
	if (game.script.meta?.author) record.script.author = game.script.meta.author;
	const storyteller = game.storytellerName?.trim();
	if (storyteller) record.storyteller = storyteller;
	if (ending.winner) {
		record.winner = ending.winner;
		record.endReason = ending.reason ?? detectedEndReason(game, characters, ending.winner);
	}
	return record;
}
