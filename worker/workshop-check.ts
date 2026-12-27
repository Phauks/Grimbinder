/**
 * The server's own read of a file before it is published (security review W5, 2026-12-18): the
 * same `checkSharedFile` the app runs before publishing and before the Library, so a file sent
 * straight to the API that the app would refuse is never listed. The characters it
 * checks against are the main game's, read from its file once per Worker.
 */
import type { CharacterId, GameData } from '../src/lib/core/data/index.ts';
import { gameDataOf } from '../src/lib/core/modes/game-file-data.ts';
import type { GameFile } from '../src/lib/core/modes/types.ts';
import { checkSharedFile } from '../src/lib/core/modes/shared-file.ts';
import type { WorkshopKind } from '../src/lib/core/workshop/workshop.ts';

let main: { data: GameData; known: Set<CharacterId> } | undefined;

/** Read only when a file is published: it is most of the Worker's text. */
async function mainGame() {
	if (main) return main;
	const { default: file } = await import('../src/lib/core/data/games/last-orders.game.json');
	const data = gameDataOf(file as unknown as GameFile);
	return (main = { data, known: new Set(data.characters.map((c) => c.id)) });
}

/** The first problem the app's checks find in the file; undefined when it reads cleanly. */
export async function fileProblem(kind: WorkshopKind, file: unknown): Promise<string | undefined> {
	const { data, known } = await mainGame();
	const checked = checkSharedFile(kind, file, data, known);
	return checked.ok ? undefined : (checked.issues[0] ?? 'This file has a problem.');
}
