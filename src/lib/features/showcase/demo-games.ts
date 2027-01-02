import type { GameData, Script } from '#lib/core/data/index.ts';
import {
	DEMO_END,
	DEMO_SEATS,
	SECOND_TOWN,
	demoGameSteps,
	demoGuesses,
	demoScript
} from '#lib/core/demo/demo-game.ts';
import { systemContext } from '#lib/core/engine/index.ts';
import { characterLookup, type GameId } from '#lib/core/model/index.ts';
import { gameNightNumber } from '#lib/core/rules/game-phase.ts';
import { endedGames, gameStarts, nightStarts } from '#lib/features/board/game-progress.ts';
import { forgetGame } from '#lib/features/game/forget-game.ts';
import { spectatorGuesses } from '#lib/features/room/spectator-guesses.svelte.ts';
import { OpenGame } from '#lib/features/game/session.svelte.ts';
import { customGames } from '#lib/features/modes/custom-games.svelte.ts';
import { loadIncludedGame } from '#lib/features/modes/included-game.ts';
import { demoGameIds, keepDemoGames, type DemoGames } from './demo-game-ids.ts';

const MINUTE = 60_000;

/**
 * The Features page's demo games (plan M95), kept on this device apart from the person's own:
 * never in Join game's list, the menu's last game or History (`isSideGame`). The page builds
 * them afresh each time it opens, so whatever was changed in them last time is gone, and
 * deletes the ones before.
 */
async function buildGame(
	data: GameData,
	script: Script,
	upTo: 'day2' | 'over',
	names?: readonly string[]
): Promise<GameId> {
	// The demo is the same table on every device, without this device's room map.
	// Its own clock: a minute for each step, up to now, so History and Notes have the first two
	// days and nights as a real game does.
	let clock = Date.now() - 1000 * MINUTE;
	const open = await OpenGame.create(
		data,
		script,
		DEMO_SEATS.length,
		undefined,
		{ ...systemContext(characterLookup(data, script)), now: () => clock },
		undefined,
		{
			room: false
		}
	);
	const gameId = open.game.gameId;
	const steps = demoGameSteps(open.game.seating, upTo);
	clock = Date.now() - steps.length * MINUTE;
	for (const step of steps) {
		clock += MINUTE;
		const command = typeof step === 'function' ? step(open.game) : step;
		// The first thing the Storyteller tells a player is on the first night.
		if (command.type === 'RecordNightInfo') gameStarts.start(gameId, clock);
		if (command.type === 'Dusk') nightStarts.start(gameId, gameNightNumber(open.game), clock);
		open.run(command);
	}
	for (const [i, playerName] of names?.entries() ?? [])
		open.run({ type: 'RenameSeat', seatId: open.game.seating[i], playerName });
	await open.save();
	if (upTo === 'over') {
		endedGames.end(gameId, DEMO_END.winner, DEMO_END.reason);
		spectatorGuesses.save(gameId, demoGuesses(open.game.seating));
	}
	return gameId;
}

/** Builds the demo games, saved like any other, and deletes the ones before. */
export async function loadDemoGames(data: GameData): Promise<DemoGames> {
	const previous = demoGameIds();
	await loadIncludedGame();
	const script = demoScript(customGames.included!, data);
	const games: DemoGames = {
		day: await buildGame(data, script, 'day2'),
		over: await buildGame(data, script, 'over'),
		towns: await buildGame(data, script, 'day2'),
		secondTown: await buildGame(data, script, 'day2', SECOND_TOWN)
	};
	keepDemoGames(games);
	await Promise.all(previous.map((id) => forgetGame(id)));
	return games;
}
