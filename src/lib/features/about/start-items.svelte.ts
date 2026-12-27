/**
 * The Workshop items on Latest that update as the app starts (Trevor, 2026-12-19), run once.
 * The update screen lists them with the app's changes (Trevor, 2026-12-27: "Update on load
 * should also reflect workshop items if those are separate, since they are showing as a popup";
 * he picked one list), and a popup tells only of those no screen listed. The Workshop's code
 * loads only on a device that downloaded something from it.
 */
import type { Component } from 'svelte';
import { hasWorkshopDownloads } from '#lib/features/workshop/workshop-downloads.svelte.ts';
import type * as StartUpdate from '#lib/features/workshop/start-update.ts';
import type { UpdateRow } from '#lib/features/workshop/workshop-updates.svelte.ts';

export type StartItem = UpdateRow & { state: 'waiting' | 'done' | 'failed' };

export interface StartRun {
	/** What there is to update is known. */
	found: Promise<void>;
	/** Everything is in, or has failed. */
	done: Promise<void>;
}

class StartItems {
	items = $state.raw<readonly StartItem[]>([]);
	/** The list's component, loaded with the Workshop's code. */
	List = $state.raw<Component<{ items: readonly StartItem[]; app: boolean }>>();
	/** `items` is what there is to update. */
	checked = $state(false);
	/** The update screen listed them, so no popup tells of them again. */
	seen = false;
	#run: StartRun | undefined;
	#code: (() => Promise<typeof StartUpdate>) | undefined;

	/**
	 * The layout says where the code is: a file that imports on demand carries the list of what
	 * to fetch with it, and the layout's already names these (check:load-size).
	 */
	from(code: () => Promise<typeof StartUpdate>): void {
		this.#code = code;
	}

	start(): StartRun {
		if (this.#run) return this.#run;
		let known = () => {};
		const found = new Promise<void>((resolve) => (known = resolve));
		const done = this.#update(() => known()).finally(() => {
			this.checked = true;
			known();
		});
		return (this.#run = { found, done });
	}

	async #update(known: () => void): Promise<void> {
		if (!hasWorkshopDownloads() || !this.#code) return;
		try {
			const code = await this.#code();
			this.List = code.List;
			await code.updateShowing((items) => {
				this.items = items;
				this.checked = true;
				known();
			});
		} catch {
			// Offline, or the Workshop is away: Updates checks again when opened.
		}
	}
}

export const startItems = new StartItems();
