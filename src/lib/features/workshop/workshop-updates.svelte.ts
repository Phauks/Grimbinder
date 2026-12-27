/**
 * Updates (Trevor, 2026-12-18, menu option A): the Workshop items in the Library that have a
 * newer version, each on Latest or kept at its version ("allow version locking, or just
 * setting to 'latest'"). Update all updates those on Latest.
 */
import { newestFor, type WorkshopItem, type WorkshopKind } from '#lib/core/workshop/workshop.ts';
import { errorMessage } from '#lib/features/errors/app-error.ts';
import { downloadItem, fetchItemPage } from './workshop-api.ts';
import {
	addDownload,
	followsBeta,
	isKept,
	libraryDownloads,
	libraryVersion
} from './workshop-library.svelte.ts';
import { workshopList } from './workshop-list.svelte.ts';

/** One item with a newer version than the Library's. */
export interface UpdateRow {
	id: string;
	kind: WorkshopKind;
	name: string;
	/** The version in the Library. */
	have: number;
	newest: number;
	/** The newest version's notes. */
	notes: string;
}

/** Who follows `updateLatest`: what it found, then each item as it ends. */
export interface UpdateProgress {
	found(rows: readonly UpdateRow[]): void;
	done(id: string, updated: boolean): void;
}

/** Downloads an item into the Library, after what it needs that isn't there yet. */
export async function addWithNeeds(
	{ id, kind }: Pick<WorkshopItem, 'id' | 'kind'>,
	version?: number,
	replace = false
): Promise<void> {
	const page = await fetchItemPage(id);
	for (const need of page?.needs ?? []) {
		if (libraryVersion(need.id) === undefined) {
			await addDownload(need.kind, await downloadItem(need.id), replace);
		}
	}
	await addDownload(kind, await downloadItem(id, version), replace);
}

class Updates {
	rows = $state.raw<UpdateRow[]>([]);
	status = $state<'idle' | 'loading' | 'ready' | 'failed'>('idle');
	/** Why the last check failed; empty otherwise. */
	error = $state('');
	/** The items being updated now. */
	busy = $state.raw<ReadonlySet<string>>(new Set());

	/** Checks every downloaded item against the Workshop. */
	async load(): Promise<void> {
		if (this.status === 'loading') return;
		this.status = 'loading';
		try {
			await workshopList.load(true);
			const listed = new Map(workshopList.items.map((item) => [item.id, item]));
			// A listed item's page is fetched only when it has a newer version (for its notes);
			// an unlisted one's or one on its beta always, as the list doesn't hold those.
			const checks = libraryDownloads()
				.filter((d) => followsBeta(d.id) || (listed.get(d.id)?.version ?? Infinity) > d.version)
				.map(async (d): Promise<UpdateRow | undefined> => {
					const page = await fetchItemPage(d.id);
					if (!page) return undefined;
					const newest = newestFor(page, followsBeta(d.id));
					if (newest <= d.version) return undefined;
					return {
						id: d.id,
						kind: d.kind,
						name: page.item.name,
						have: d.version,
						newest,
						notes: page.versions.find((v) => v.version === newest)?.notes ?? ''
					};
				});
			this.rows = (await Promise.all(checks))
				.filter((row): row is UpdateRow => row !== undefined)
				.sort((a, b) => a.name.localeCompare(b.name));
			this.error = '';
			this.status = 'ready';
		} catch (e) {
			this.error = errorMessage(e);
			this.status = 'failed';
		}
	}

	/** Updates one item to its newest version, with what it needs that isn't here yet. */
	async update(id: string): Promise<void> {
		const row = this.rows.find((r) => r.id === id);
		if (!row || this.busy.has(id)) return;
		this.busy = new Set([...this.busy, id]);
		try {
			await addWithNeeds(row, row.newest);
			this.rows = this.rows.filter((r) => r.id !== id);
		} finally {
			this.busy = new Set([...this.busy].filter((b) => b !== id));
		}
	}
}

export const updates = new Updates();

/**
 * Items on Latest update on their own when the app starts (Trevor, 2026-12-19: "Yes", to
 * updating them the way Steam Workshop does); kept ones stay. How many were updated. A game in
 * progress keeps the mode it started with (`modeOfRecord`), so nothing changes mid-game.
 */
export async function updateLatest(progress?: UpdateProgress): Promise<number> {
	if (libraryDownloads().every((d) => d.kept)) return 0;
	await updates.load();
	const latest = updates.rows.filter((row) => !isKept(row.id));
	progress?.found(latest);
	let updated = 0;
	for (const row of latest) {
		let done = true;
		try {
			await updates.update(row.id);
			updated += 1;
		} catch {
			// Left for Updates, where it shows with its own Update button.
			done = false;
		}
		progress?.done(row.id, done);
	}
	return updated;
}
