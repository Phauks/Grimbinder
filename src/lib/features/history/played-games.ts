/**
 * Keeps each finished game a player's phone was in (Trevor, 2026-12-23): from what the room
 * sends every phone when the game ends, and from the grimoire once the Storyteller shares it.
 * Nothing is kept while a game goes on, and nothing a phone was not already sent.
 */
import { fromScript, scriptLogo, type Script } from '#lib/core/data/index.ts';
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import { alignmentOf, trueCharacter, type GameId } from '#lib/core/model/index.ts';
import { readSavedGame } from '#lib/core/engine/index.ts';
import type { PublicHistory } from '#lib/core/sync/public-history.ts';
import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
import type { PlayerView, SharedGrimoire } from '#lib/core/sync/room.ts';
import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
import { OpenGame } from '#lib/features/game/session.svelte.ts';
import { idbStore } from '#lib/ui/idb-store.ts';
import { playedGameList, type PlayedGame } from './played-game-list.ts';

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
					}
	};
}

const known = (gameId: GameId) => playedGameList.read().find((g) => g.gameId === gameId);

function put(played: PlayedGame): void {
	const others = playedGameList.read().filter((g) => g.gameId !== played.gameId);
	const all = [...others, played].sort((a, b) => a.endedAt - b.endedAt);
	playedGameList.write(all.slice(-PLAYED_GAMES_KEPT));
	for (const { gameId } of all.slice(0, -PLAYED_GAMES_KEPT)) void forgetStory(gameId);
}

/** The script's logo; none when the official data can't be loaded. */
async function logoOf(script: Script): Promise<string | undefined> {
	try {
		return scriptLogo(fromScript(script, await loadOfficialData()).script);
	} catch {
		return undefined;
	}
}

/** Keeps the game this phone was sent the end of, or drops it when it goes on after all. */
export async function keepPlayed(view: PlayerView, script: Script | undefined): Promise<void> {
	const { gameId, public: table } = view;
	if (!gameId) return;
	const before = known(gameId);
	if (!view.ended) return before && forgetPlayed(gameId);
	const logo = before?.logo ?? (script && (await logoOf(script)));
	const played = playedGameOf(view, script, before, Date.now(), logo);
	if (!played || !table) return;
	if (JSON.stringify(played) !== JSON.stringify(before)) put(played);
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
	const { game, characters } = OpenGame.watch(
		await loadOfficialData(),
		readSavedGame(grimoire.saved)
	);
	const { seatId } = before.me;
	const characterId = game.seats[seatId] && trueCharacter(game, seatId, characters);
	if (!characterId) return;
	const alignment = alignmentOf(game, seatId);
	const character = characters.get(characterId)?.name;
	put({
		...(known(gameId) ?? before),
		me: {
			seatId,
			characterId,
			...(character ? { character } : {}),
			...(alignment ? { alignment } : {})
		}
	});
}

const forgetStory = (gameId: GameId) =>
	stories.run('readwrite', (s) => s.delete(gameId)).catch(() => undefined);

/** Forgets a played game and its story. */
export async function forgetPlayed(gameId: GameId): Promise<void> {
	playedGameList.write(playedGameList.read().filter((g) => g.gameId !== gameId));
	await forgetStory(gameId);
}
