/**
 * The server's own read of a file before it is published (security review W5, 2026-12-18): the
 * same `checkSharedFile` the app runs before publishing and before the Library, so a file sent
 * straight to the API that the app would refuse is never listed. The official characters it
 * checks against are the app's own data files, read once per Worker from its assets.
 */
import type { CharacterId, GameData } from '../src/lib/core/data/index.ts';
import { loadGameData } from '../src/lib/core/data/game-data.ts';
import { checkSharedFile } from '../src/lib/core/modes/shared-file.ts';
import type { WorkshopKind } from '../src/lib/core/workshop/workshop.ts';

let official: Promise<{ data: GameData; known: Set<CharacterId> }> | undefined;

async function asset(assets: Fetcher, origin: URL, path: string): Promise<unknown> {
	const response = await assets.fetch(new URL(path, origin));
	if (!response.ok) throw new Error(`${path}: ${response.status}`);
	return response.json();
}

function officialData(assets: Fetcher, origin: URL) {
	official ??= Promise.all([
		asset(assets, origin, '/data/roles.json'),
		asset(assets, origin, '/data/jinxes.json'),
		asset(assets, origin, '/data/nightsheet.json')
	])
		.then(([roles, jinxes, nightsheet]) => {
			const data = loadGameData({ roles, jinxes, nightsheet });
			return { data, known: new Set(data.characters.map((c) => c.id)) };
		})
		.catch((error: unknown) => {
			// Asked again next time rather than kept failed.
			official = undefined;
			throw error;
		});
	return official;
}

/** The first problem the app's checks find in the file; undefined when it reads cleanly. */
export async function fileProblem(
	assets: Fetcher,
	origin: URL,
	kind: WorkshopKind,
	file: unknown
): Promise<string | undefined> {
	const { data, known } = await officialData(assets, origin);
	const checked = checkSharedFile(kind, file, data, known);
	return checked.ok ? undefined : (checked.issues[0] ?? 'This file has a problem.');
}
