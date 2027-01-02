/**
 * A game from the Steam Workshop (Trevor, 2027-01-01, picked "Both A and B now"): our Worker asks
 * Steam what the link names, and the file comes straight from Steam to this browser.
 */
import {
	STEAM_GAME_API,
	steamItem,
	type SteamGame,
	type SteamGameAnswer
} from '#lib/core/tabletop-simulator/steam-game.ts';
import { MAX_IMPORT_SIZE } from '#lib/features/scripts/import-size.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { fetchJson, fetchWithTimeout } from '#lib/ui/fetch.ts';
import { GameProblem, tooLarge } from './game-bytes.ts';

/** The largest game on Steam is over 20 MB, and a phone may be on a slow connection. */
const DOWNLOAD_MS = 5 * 60_000;

const unreachable = () => new GameProblem(t('table-import.get.unreachable'));

/** What Steam says of the game this link names. */
export async function findSteamGame(link: string): Promise<SteamGame> {
	const id = steamItem(link);
	if (!id) throw new GameProblem(t('table-import.get.notLink'));
	const { response, body } = await fetchJson(STEAM_GAME_API, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ id })
	}).catch(() => {
		throw unreachable();
	});
	if (!response.ok || !body) throw new GameProblem(t('table-import.get.steamDown'));
	const answer = body as SteamGameAnswer;
	if ('problem' in answer) throw new GameProblem(t(`table-import.get.${answer.problem}`));
	return answer.game;
}

/** The game's file; `onBytes` hears how much of it is here. */
export async function downloadSteamGame(
	game: SteamGame,
	signal: AbortSignal,
	onBytes: (have: number) => void
): Promise<Uint8Array> {
	if (game.size > MAX_IMPORT_SIZE) throw tooLarge();
	try {
		const response = await fetchWithTimeout(game.file, {
			credentials: 'omit',
			referrerPolicy: 'no-referrer',
			timeoutMs: DOWNLOAD_MS,
			signal
		});
		if (!response.ok || !response.body) throw unreachable();
		const parts: Uint8Array<ArrayBuffer>[] = [];
		let have = 0;
		const reader = response.body.getReader();
		for (let part = await reader.read(); !part.done; part = await reader.read()) {
			parts.push(part.value);
			have += part.value.length;
			if (have > MAX_IMPORT_SIZE) {
				void reader.cancel();
				throw tooLarge();
			}
			onBytes(have);
		}
		return new Uint8Array(await new Blob(parts).arrayBuffer());
	} catch (e) {
		if (e instanceof GameProblem || signal.aborted) throw e;
		throw unreachable();
	}
}
