/**
 * The nomination clocks in this device's Library (Trevor, 2026-12-22: "Allow workshop item to
 * replace the clock for nominations"), made here, downloaded from the Workshop or added as a
 * file, and the one the Storyteller's board shows (Theme > Board).
 */
import type { ClockFile } from '#lib/core/nomination-clock/clock-file.ts';
import { boardLooks } from '#lib/features/board/board-looks.svelte.ts';
import { clockFiles } from './clock-store.ts';

class NominationClocks {
	/** Every clock on this device, by name; empty until first read. */
	list = $state.raw<ClockFile[]>([]);
	#loading: Promise<void> | undefined;

	/** Reads the clocks on this device, once; later calls wait for the same read. */
	load(): Promise<void> {
		this.#loading ??= clockFiles
			.readAll()
			.then((clocks) => {
				this.list = clocks;
			})
			.catch(() => {
				// IndexedDB blocked (some private windows): no clocks, the app's own shows.
				this.#loading = undefined;
			});
		return this.#loading;
	}

	get(id: string): ClockFile | undefined {
		return this.list.find((clock) => clock.id === id);
	}

	/** Adds a clock, or replaces the one with its id. */
	async add(clock: ClockFile): Promise<void> {
		await this.load();
		await clockFiles.write(clock);
		this.list = [...this.list.filter((c) => c.id !== clock.id), clock].sort((a, b) =>
			a.name.localeCompare(b.name)
		);
	}

	/** Takes a clock away; a board showing it goes back to the app's own. */
	async remove(id: string): Promise<void> {
		await clockFiles.remove(id);
		this.list = this.list.filter((clock) => clock.id !== id);
		if (boardLooks.current.clock === id) boardLooks.update({ clock: '' });
	}

	/** The clock this device's boards show; undefined for the app's own. */
	get active(): ClockFile | undefined {
		const { clock } = boardLooks.current;
		if (!clock) return undefined;
		void this.load();
		return this.get(clock);
	}
}

export const nominationClocks = new NominationClocks();
