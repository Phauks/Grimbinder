import { editionScript, type GameData, type Script } from '#lib/core/data/index.ts';
import { DEMO_EDITION, DEMO_END, DEMO_SEATS, demoGameSteps } from '#lib/core/demo/demo-game.ts';
import type { GameId } from '#lib/core/model/index.ts';
import { endedGames, gameStarts } from '#lib/features/board/device-notes.ts';
import { forgetGame } from '#lib/features/game/forget-game.ts';
import { OpenGame } from '#lib/features/game/session.svelte.ts';
import { demoGameIds, keepDemoGames, type DemoGames } from './demo-game-ids.ts';

/**
 * The Features page's demo games (plan M95), kept on this device apart from the person's own:
 * never in Join game's list, the menu's last game or History (`isSideGame`). The page builds
 * them afresh each time it opens, so whatever was changed in them last time is gone, and
 * deletes the ones before.
 */
async function buildGame(data: GameData, script: Script, upTo: 'day2' | 'over'): Promise<GameId> {
	// The demo is the same table on every device, without this device's room map.
	const open = await OpenGame.create(
		data,
		script,
		DEMO_SEATS.length,
		undefined,
		undefined,
		undefined,
		{
			room: false
		}
	);
	for (const step of demoGameSteps(open.game.seating, upTo))
		open.run(typeof step === 'function' ? step(open.game) : step);
	await open.save();
	const gameId = open.game.gameId;
	gameStarts.start(gameId);
	if (upTo === 'over') endedGames.end(gameId, DEMO_END.winner, DEMO_END.reason);
	return gameId;
}

/** Builds both demo games, saved like any other, and deletes the ones before. */
export async function loadDemoGames(data: GameData): Promise<DemoGames> {
	const previous = demoGameIds();
	const loaded = editionScript(DEMO_EDITION, data);
	if (!loaded) throw new Error(`no edition ${DEMO_EDITION}`);
	const script: Script = {
		meta: loaded.meta,
		entries: loaded.characters.map((c) => ({ kind: 'official', id: c.id }))
	};
	const games: DemoGames = {
		day: await buildGame(data, script, 'day2'),
		over: await buildGame(data, script, 'over')
	};
	keepDemoGames(games);
	await Promise.all(previous.map((id) => forgetGame(id)));
	return games;
}
