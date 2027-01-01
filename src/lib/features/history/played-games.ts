/**
 * Keeps each finished game a player's phone was in (Trevor, 2026-12-23): from what the room
 * sends every phone when the game ends, and from the grimoire once the Storyteller shares it.
 * Nothing is kept while a game goes on, and nothing a phone was not already sent.
 */
import { takenPart, type GameTold } from '#lib/core/achievements/index.ts';
import { fromScript, scriptLogo, type GameData, type Script } from '#lib/core/data/index.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import {
	alignmentOf,
	characterLookup,
	trueCharacter,
	type GameId,
	type SeatId
} from '#lib/core/model/index.ts';
import { readSavedGame } from '#lib/core/engine/index.ts';
import type { EndReason } from '#lib/core/rules/game-end/saved-end-reason.ts';
import { deriveGameRecord } from '#lib/core/stats/index.ts';
import type { PublicHistory } from '#lib/core/sync/public-history.ts';
import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
import type { PlayerView, SharedGrimoire } from '#lib/core/sync/room.ts';
import { unlocks } from '#lib/features/achievements/unlocks.svelte.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import { OpenGame } from '#lib/features/game/session.svelte.ts';
import { idbStore } from '#lib/ui/idb-store.ts';
import type { PlayedGame } from '#lib/core/protocol/history/played-game.ts';
import { playedGameList, playedPart } from './played-game-list.ts';
import { noteMoment } from '#lib/features/surveys/moments.ts';

/** The most kept; the oldest go first. */
export const PLAYED_GAMES_KEPT = 200;

export type TownSeat = Pick<PublicSeat, 'seatId' | 'seatNumber' | 'playerName'>;

/** What a played game opens to: the game as the town saw it, and the grimoire if it was shared. */
export interface PlayedStory {
	seats: TownSeat[];
	history?: PublicHistory;
	grimoire?: SharedGrimoire;
}

const stories = idbStore('grim-games-played', 'stories');

export const playedStory = (gameId: GameId): Promise<PlayedStory | undefined> =>
	stories.run<PlayedStory | undefined>('readonly', (s) => s.get(gameId)).catch(() => undefined);

/** One change to a story at a time, so the grimoire and the end of the game never overwrite. */
let writing: Promise<unknown> = Promise.resolve();
function changeStory(gameId: GameId, change: (story: PlayedStory) => PlayedStory): Promise<void> {
	const next = writing.then(async () => {
		const story = change((await playedStory(gameId)) ?? { seats: [] });
		await stories.run('readwrite', (s) => s.put(story, gameId));
	});
	// Storage full or blocked: the game keeps its row, with no story to open.
	writing = next.catch(() => undefined);
	return writing as Promise<void>;
}

/** The row for a game that has ended for this phone, or undefined while there is none to keep. */
export function playedGameOf(
	view: PlayerView,
	script: Script | undefined,
	before: PlayedGame | undefined,
	now: number,
	logo?: string
): PlayedGame | undefined {
	const { ended, gameId, me, public: table, role } = view;
	if (!ended || !gameId || !me.seatId || !table || !script) return undefined;
	const day = table.history?.stages.findLast((s) => s.kind === 'day')?.number;
	const name = script.entries.flatMap((e) =>
		e.kind === 'custom' && e.character.id === role?.characterId ? [e.character.name] : []
	)[0];
	// The grimoire told their teams, so what the room shows never replaces it.
	const others = before?.others?.some((o) => o.team)
		? before.others
		: table.seats.flatMap((s) =>
				s.seatId !== me.seatId && !s.notInPlay && s.playerName ? [{ name: s.playerName }] : []
			);
	return {
		playedVersion: 1,
		gameId,
		game: rulesetOf(script).id,
		...(script.meta?.name ? { script: script.meta.name } : {}),
		...(logo ? { logo } : {}),
		...(table.storytellerName ? { storyteller: table.storytellerName } : {}),
		endedAt: before?.endedAt ?? now,
		...(ended.winner ? { winner: ended.winner } : {}),
		...(ended.reason ? { reason: ended.reason } : {}),
		...(day ? { day } : {}),
		// Once the grimoire told the true character, what the phone was shown never replaces it.
		me:
			before?.me.characterId && before.me.seatId === me.seatId
				? before.me
				: {
						seatId: me.seatId,
						...(role?.characterId ? { characterId: role.characterId } : {}),
						...(name ? { character: name } : {}),
						...(role?.alignment ? { alignment: role.alignment } : {})
					},
		...(others.length ? { others } : {})
	};
}

/**
 * What achievements may ask of the game before its grimoire is shared: only what the town knew,
 * and the player's own character.
 */
export function toldToTown(
	{ public: table, role }: PlayerView,
	script: Script,
	data: Pick<GameData, 'characters'>
): GameTold {
	const own = role?.characterId;
	const type = own && characterLookup(data, script).get(own)?.type;
	return {
		players: (table?.seats ?? []).filter((s) => !s.traveller && !s.late && !s.notInPlay).length,
		finalThree: false,
		ruleCharacters: table?.ruleCharacters ?? [],
		inPlay: own ? [own] : [],
		seat: {
			held: own ? [{ characterId: own, ...(role.alignment && { alignment: role.alignment }) }] : [],
			types: type ? [type] : [],
			...(role?.alignment ? { team: role.alignment } : {})
		}
	};
}

/** The same from the whole game, once its grimoire is shared. */
function toldByGrimoire(
	grimoire: SharedGrimoire,
	{ endedAt, winner, reason }: PlayedGame,
	seatId: SeatId,
	data: Pick<GameData, 'characters'>
): GameTold {
	const ending = { endedAt, winner, reason: reason as EndReason | undefined };
	const record = deriveGameRecord(readSavedGame(grimoire.saved), ending, data, 'player');
	const { players, finalThree, ruleCharacters, inPlay, seat } = takenPart(record, seatId);
	return { players, finalThree, ruleCharacters, inPlay, seat };
}

const known = (gameId: GameId) => playedGameList.read().find((g) => g.gameId === gameId);

function put(played: PlayedGame): void {
	const others = playedGameList.read().filter((g) => g.gameId !== played.gameId);
	const all = [...others, played].sort((a, b) => a.endedAt - b.endedAt);
	playedGameList.write(all.slice(-PLAYED_GAMES_KEPT));
	for (const { gameId } of all.slice(0, -PLAYED_GAMES_KEPT)) void forgetStory(gameId);
}

/** The script's logo and what achievements ask; neither when the official data can't be loaded. */
async function fromData(
	view: PlayerView,
	script: Script
): Promise<{ logo?: string; told?: GameTold }> {
	try {
		const data = await loadOfficialData();
		return {
			logo: scriptLogo(fromScript(script, data).script),
			told: toldToTown(view, script, data)
		};
	} catch {
		return {};
	}
}

/** Keeps the game this phone was sent the end of, or drops it when it goes on after all. */
export async function keepPlayed(view: PlayerView, script: Script | undefined): Promise<void> {
	const { gameId, public: table } = view;
	if (!gameId) return;
	const before = known(gameId);
	if (!view.ended) return before && forgetPlayed(gameId);
	const found = script ? await fromData(view, script) : {};
	const played = playedGameOf(view, script, before, Date.now(), before?.logo ?? found.logo);
	if (!played || !table) return;
	// What the grimoire told stays, as the player's true character does.
	const told = before?.told ?? found.told;
	if (told) played.told = told;
	if (!before) noteMoment('finished');
	if (JSON.stringify(played) !== JSON.stringify(before)) {
		put(played);
		unlocks.gameEnded(gameId, before && playedPart(before));
	}
	const seats = table.seats.map(({ seatId, seatNumber, playerName }) => ({
		seatId,
		seatNumber,
		...(playerName ? { playerName } : {})
	}));
	await changeStory(gameId, ({ grimoire }) => ({
		seats,
		...(table.history ? { history: table.history } : {}),
		...(grimoire ? { grimoire } : {})
	}));
}

/** Keeps the grimoire the Storyteller shared after the game, and the player's true character. */
export async function keepShared(
	gameId: GameId,
	grimoire: SharedGrimoire | undefined
): Promise<void> {
	const before = known(gameId);
	if (!before) return;
	await changeStory(gameId, ({ grimoire: _old, ...story }) => {
		void _old;
		return grimoire ? { ...story, grimoire } : story;
	});
	if (!grimoire) return;
	const data = await loadOfficialData();
	const { game, characters } = OpenGame.watch(data, readSavedGame(grimoire.saved));
	const { seatId } = before.me;
	const characterId = game.seats[seatId] && trueCharacter(game, seatId, characters);
	if (!characterId) return;
	const alignment = alignmentOf(game, seatId);
	const character = characters.get(characterId)?.name;
	const now = known(gameId) ?? before;
	const others = game.seating.flatMap((id) => {
		const { playerName: name, notInPlay } = game.seats[id];
		const team = alignmentOf(game, id);
		return id !== seatId && !notInPlay && name ? [{ name, ...(team ? { team } : {}) }] : [];
	});
	put({
		...now,
		...(others.length ? { others } : {}),
		told: toldByGrimoire(grimoire, now, seatId, data),
		me: {
			seatId,
			characterId,
			...(character ? { character } : {}),
			...(alignment ? { alignment } : {})
		}
	});
	unlocks.gameEnded(gameId, playedPart(now));
}

const forgetStory = (gameId: GameId) =>
	stories.run('readwrite', (s) => s.delete(gameId)).catch(() => undefined);

/** Forgets a played game and its story. */
export async function forgetPlayed(gameId: GameId): Promise<void> {
	playedGameList.write(playedGameList.read().filter((g) => g.gameId !== gameId));
	await forgetStory(gameId);
}
