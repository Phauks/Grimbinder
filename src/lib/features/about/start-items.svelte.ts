/**
 * The Workshop items on Latest that update as the app starts (Trevor, 2026-12-19), run once.
 * The update screen lists them with the app's changes (Trevor, 2026-12-27: "Update on load
 * should also reflect workshop items if those are separate, since they are showing as a popup";
 * he picked one list), and a popup tells only of those no screen listed. The Workshop's code
 * loads only on a device that downloaded something from it.
 */
import type { Component } from 'svelte';
import { hasWorkshopDownloads } from '#lib/features/workshop/workshop-downloads.svelte.ts';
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
	List = $state.raw<Component<{ items: readonly StartItem[] }>>();
	/** `items` is what there is to update. */
	checked = $state(false);
	finished = $state(false);
	#listed = $state(false);
	#told = $state(false);
	#run: StartRun | undefined;

	/** How many updated that the person wasn't shown, once all are done. */
	get untold(): number {
		if (!this.finished || this.#listed || this.#told) return 0;
		return this.items.filter((item) => item.state === 'done').length;
	}

	/** The update screen shows the items. */
	list(): void {
		this.#listed = true;
	}

	/** The popup has told of them. */
	tell(): void {
		this.#told = true;
	}

	start(): StartRun {
		if (this.#run) return this.#run;
		let known = () => {};
		const found = new Promise<void>((resolve) => (known = resolve));
		const done = this.#update(() => known()).finally(() => {
			this.checked = true;
			this.finished = true;
			known();
		});
		return (this.#run = { found, done });
	}

	async #update(known: () => void): Promise<void> {
		if (!hasWorkshopDownloads()) return;
		try {
			const [{ updateLatest }, list] = await Promise.all([
				import('#lib/features/workshop/workshop-updates.svelte.ts'),
				import('#lib/features/workshop/UpdatedItems.svelte')
			]);
			this.List = list.default;
			await updateLatest({
				found: (rows) => {
					this.items = rows.map((row) => ({ ...row, state: 'waiting' }));
					this.checked = true;
					known();
				},
				done: (id, updated) => {
					const state = updated ? 'done' : 'failed';
					this.items = this.items.map((item) => (item.id === id ? { ...item, state } : item));
				}
			});
		} catch {
			// Offline, or the Workshop is away: Updates checks again when opened.
		}
	}
}

export const startItems = new StartItems();
