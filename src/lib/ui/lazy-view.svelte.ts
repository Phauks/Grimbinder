import { whenIdle } from './when-idle.ts';

/**
 * A view whose code downloads apart from its screen's, for one of several that take turns in a
 * place kept for them, such as a pane's. Made once per file (`<script module>`), so it is there at
 * once whenever it shows again: `{#if notes.current}<notes.current {game} />{/if}`.
 * Ask for the views a screen has with `soon`, so by the time one is opened it has arrived. A dialog
 * or sheet uses `primitives/LazyDialog.svelte`.
 */
export class LazyView<View> {
	#view = $state.raw<View>();
	#loading: Promise<void> | undefined;
	#load: () => Promise<{ default: View }>;

	constructor(load: () => Promise<{ default: View }>) {
		this.#load = load;
	}

	/** The view, or undefined while it downloads, which the first read starts. */
	get current(): View | undefined {
		if (!this.#view) void this.fetch();
		return this.#view;
	}

	/** Downloads the view, unless it is here. One that failed is tried again when next asked for. */
	fetch(): Promise<void> {
		if (this.#view) return Promise.resolve();
		this.#loading ??= this.#load()
			.then((module) => {
				this.#view = module.default;
			})
			.finally(() => (this.#loading = undefined));
		return this.#loading;
	}
}

/**
 * Downloads these views once the screen is up and idle; for `onMount`, which calls it off. One that
 * fails says nothing here: opening it tries again.
 */
export function soon(...views: readonly LazyView<unknown>[]): () => void {
	return whenIdle(() => views.forEach((view) => void view.fetch().catch(() => {})), {
		within: 5000,
		fallback: 2000
	});
}
