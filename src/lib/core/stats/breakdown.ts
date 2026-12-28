/**
 * One person's games broken down, for History (Trevor, 2026-12-28: "how often the win as
 * certain characters, on certain scripts, with other players?"): their own as a player, or a
 * player's across a Storyteller's records. Pure; History's tables sort and filter the rows.
 *
 * Other players are matched by the name typed at the table, ignoring case and surrounding
 * spaces, and never to an account: two people with one name count as one. A player's team is
 * only known once the grimoire was shared.
 */
import type { Alignment, CharacterId } from '#lib/core/data/index.ts';
import type { PlayedGame } from '#lib/core/protocol/history/played-game.ts';
import type { GameRecord } from './record.ts';
import { playerKey, seatWon, isDecided } from './stats.ts';

/** One game this person was in. */
export interface Play {
	/** The game's ruleset id. */
	game: string;
	script?: string;
	characterId?: CharacterId;
	/** Its name, when the record or the script gave one. */
	characterName?: string;
	team?: Alignment;
	/** Undefined when nothing was decided. */
	won?: boolean;
	/** Everyone else at the table who had a name. */
	others: readonly { name: string; team?: Alignment }[];
}

export interface Tally {
	games: number;
	/** Games with a winner to have beaten or lost to. */
	decided: number;
	wins: number;
}

export interface Mate {
	/** The name as first written, most recent game first. */
	name: string;
	games: number;
	/** The games both teams are known and match, and those where they differ. */
	same: Tally;
	other: Tally;
}

export interface Breakdown {
	all: Tally;
	teams: Record<string, Tally>;
	characters: (Tally & {
		game: string;
		characterId: CharacterId;
		name?: string;
		team?: Alignment;
	})[];
	scripts: (Tally & { name: string })[];
	players: Mate[];
}

const tally = (): Tally => ({ games: 0, decided: 0, wins: 0 });

function count(into: Tally, won: boolean | undefined): void {
	into.games++;
	if (won === undefined) return;
	into.decided++;
	if (won) into.wins++;
}

/** `plays`, most recent first. */
export function breakdown(plays: readonly Play[]): Breakdown {
	const all = tally();
	const teams: Record<string, Tally> = {};
	const characters = new Map<string, Breakdown['characters'][number]>();
	const scripts = new Map<string, Breakdown['scripts'][number]>();
	const players = new Map<string, Mate>();

	for (const play of plays) {
		count(all, play.won);
		if (play.team) count((teams[play.team] ??= tally()), play.won);
		if (play.characterId) {
			let character = characters.get(play.characterId);
			if (!character) {
				character = { ...tally(), game: play.game, characterId: play.characterId };
				if (play.characterName) character.name = play.characterName;
				if (play.team) character.team = play.team;
				characters.set(play.characterId, character);
			}
			count(character, play.won);
		}
		if (play.script) {
			let script = scripts.get(play.script);
			if (!script) scripts.set(play.script, (script = { ...tally(), name: play.script }));
			count(script, play.won);
		}
		/** A name seated twice counts its game once. */
		const seen = new Set<string>();
		for (const other of play.others) {
			const key = playerKey(other.name);
			if (!key || seen.has(key)) continue;
			seen.add(key);
			let mate = players.get(key);
			if (!mate) {
				mate = { name: other.name.trim(), games: 0, same: tally(), other: tally() };
				players.set(key, mate);
			}
			mate.games++;
			if (play.team && other.team)
				count(play.team === other.team ? mate.same : mate.other, play.won);
		}
	}

	return {
		all,
		teams,
		characters: [...characters.values()],
		scripts: [...scripts.values()],
		players: [...players.values()]
	};
}

const newestFirst = <T extends { endedAt: number }>(games: readonly T[]) =>
	[...games].sort((a, b) => b.endedAt - a.endedAt);

/** A player's own games, as their History keeps them. */
export function playsOfPlayed(games: readonly PlayedGame[]): Play[] {
	return newestFirst(games).map(({ game, script, winner, me, others }) => ({
		game,
		...(script ? { script } : {}),
		...(me.characterId ? { characterId: me.characterId } : {}),
		...(me.character ? { characterName: me.character } : {}),
		...(me.alignment ? { team: me.alignment } : {}),
		...(winner && me.alignment ? { won: winner === me.alignment } : {}),
		others: others ?? []
	}));
}

/** The games in a Storyteller's records that a player of this name was in. */
export function playsOfRecords(records: readonly GameRecord[], name: string): Play[] {
	const wanted = playerKey(name);
	return newestFirst(records).flatMap((record): Play[] => {
		const seat = record.seats.find((s) => s.playerName && playerKey(s.playerName) === wanted);
		if (!seat) return [];
		const team = seat.end?.alignment ?? seat.start?.alignment;
		const id = seat.start?.characterId;
		const known = id === undefined ? undefined : record.characters[id]?.name;
		return [
			{
				game: record.game,
				...(record.script.name ? { script: record.script.name } : {}),
				...(id ? { characterId: id } : {}),
				...(known ? { characterName: known } : {}),
				...(team ? { team } : {}),
				...(isDecided(record) && (record.winners || team)
					? { won: seatWon(record, seat, team) }
					: {}),
				others: record.seats.flatMap((other) => {
					if (other === seat || !other.playerName) return [];
					const theirs = other.end?.alignment ?? other.start?.alignment;
					return [{ name: other.playerName, ...(theirs ? { team: theirs } : {}) }];
				})
			}
		];
	});
}
