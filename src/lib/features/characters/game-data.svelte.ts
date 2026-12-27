import type { GameData } from '#lib/core/data/index.ts';

/**
 * The main game's characters, read once from its file with their rules
 * (the service worker precaches it, so this works offline). It loads
 * only when a screen asks: it is larger than the rest of Home.
 */
let data = $state<GameData | undefined>(undefined);
let loading: Promise<GameData> | undefined;

async function read(): Promise<GameData> {
	const [{ gameDataOf }, { loadIncludedGame }] = await Promise.all([
		import('#lib/core/modes/game-file-data.ts'),
		import('#lib/features/modes/included-game.ts')
	]);
	return (data = gameDataOf(await loadIncludedGame()));
}

/** The service worker answering for this page, which has the files stored; none on a first visit. */
const answering = () => globalThis.navigator?.serviceWorker?.controller ?? undefined;

/**
 * Reads the files again by itself once they may be in reach: the connection is back, or the
 * service worker, which has them, now answers for this page (on a first visit it takes over a
 * moment after the page opens).
 */
let waiting = false;
function readOnceInReach(): void {
	if (waiting || typeof window === 'undefined') return;
	waiting = true;
	const worker = navigator.serviceWorker as ServiceWorkerContainer | undefined;
	const again = () => {
		window.removeEventListener('online', again);
		worker?.removeEventListener('controllerchange', again);
		waiting = false;
		// Failing again, it waits again.
		loadOfficialData().catch(() => undefined);
	};
	window.addEventListener('online', again);
	worker?.addEventListener('controllerchange', again);
}

/** A failed read is not kept: the next call reads again. */
export function loadOfficialData(): Promise<GameData> {
	if (loading) return loading;
	const before = answering();
	loading = read()
		// The service worker took over meanwhile.
		.catch((e: unknown) => {
			if (answering() === before) throw e;
			return read();
		})
		.catch((e: unknown) => {
			loading = undefined;
			readOnceInReach();
			throw e;
		});
	return loading;
}

export const officialData = {
	get current() {
		return data;
	}
};
