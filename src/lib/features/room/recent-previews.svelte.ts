import { SvelteMap } from 'svelte/reactivity';
import { forgetRoom, thisPhonesRemovedProbe } from './room-memory.svelte.ts';
import { fetchRoomPreview, type GamePreview } from './room-preview.ts';

/**
 * What the rooms this device joined play now, each asked once, for Join game's As player and
 * Home's Your games. A room found closed is null and forgotten; one not yet answered, or that
 * couldn't be reached, is undefined. Call it as a component starts.
 */
export function recentPreviews(codes: () => readonly string[]): {
	of(code: string): GamePreview | null | undefined;
} {
	const found = new SvelteMap<string, GamePreview | null>();
	const asked: string[] = [];
	const abort = new AbortController();
	$effect(() => {
		for (const code of codes()) {
			if (asked.includes(code)) continue;
			asked.push(code);
			// A room that rests with an unfinished game tells only those who were in it.
			thisPhonesRemovedProbe(code)
				.then((probe) => fetchRoomPreview(code, abort.signal, probe))
				.then(
					(game) => {
						found.set(code, game ?? null);
						if (!game) forgetRoom(code);
					},
					() => {}
				);
		}
	});
	$effect(() => () => abort.abort());
	return { of: (code) => found.get(code) };
}
