import { SvelteMap } from 'svelte/reactivity';
import type { Layer } from '#lib/core/backgrounds/layers.ts';
import { placeLookPath, readRoomBackground } from '#lib/core/sync/room-background.ts';
import { loadRoomFile } from '#lib/features/room/room-file.ts';

/** The backgrounds of the room's places (plan M231), each loaded once, by its hash. */
const loaded = new SvelteMap<string, Layer[]>();
const loading: Record<string, true> = {};

/** The layers of the place's background `hash` in room `code`; undefined until they are here. */
export function placeLayers(
	code: string | undefined,
	hash: string | undefined
): Layer[] | undefined {
	if (!code || !hash) return undefined;
	const layers = loaded.get(hash);
	if (!layers && !loading[hash]) {
		loading[hash] = true;
		void load(code, hash).finally(() => delete loading[hash]);
	}
	return layers;
}

async function load(code: string, hash: string): Promise<void> {
	const text = await loadRoomFile(placeLookPath(code, hash), hash);
	const layers = text && readRoomBackground(JSON.parse(text));
	if (layers) loaded.set(hash, layers);
}
