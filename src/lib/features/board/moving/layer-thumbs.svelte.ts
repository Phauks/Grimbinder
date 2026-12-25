import { SvelteMap } from 'svelte/reactivity';
import type { Layer } from '#lib/core/backgrounds/layers.ts';

/** Small still pictures of layered backgrounds, drawn once each while the app is open. */
const drawn = new SvelteMap<string, string>();
const keyOf = (layers: readonly Layer[]) => JSON.stringify(layers);

/** The picture of `layers`, or undefined until it is drawn (LayerThumbs.svelte). */
export const layerThumb = (layers: readonly Layer[]): string | undefined =>
	drawn.get(keyOf(layers));
export const keepLayerThumb = (layers: readonly Layer[], url: string): void =>
	void drawn.set(keyOf(layers), url);
