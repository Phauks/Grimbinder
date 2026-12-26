/**
 * The background on the Background builder (M201), kept on this device as it changes, in
 * IndexedDB since its layers may hold pictures. Save puts it in the Library.
 */
import { artPackId } from '#lib/core/art/art-pack.ts';
import {
	MAX_BACKGROUND_NAME,
	readBackgroundFile,
	type BackgroundFile
} from '#lib/core/backgrounds/background-file.ts';
import { EXAMPLE_BACKGROUND } from '#lib/core/backgrounds/example.ts';
import { readLayers, type Layer } from '#lib/core/backgrounds/layers.ts';
import { libraryBackgrounds } from '#lib/features/board/library-backgrounds.svelte.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { idbStore } from '#lib/ui/idb-store.ts';
import { LayerList } from './layer-list.svelte.ts';

const kept = idbStore('grim-games-background-builder', 'draft');
const KEY = 'draft';
/** How long after the last change it is written. */
const WRITE_AFTER = 400;

/** What a new background starts from, so there is something to change. */
const START: readonly Layer[] = (() => {
	const read = readLayers(EXAMPLE_BACKGROUND.scene.layers);
	return read.ok ? read.layers : [];
})();

const textOf = (name: string, layers: readonly Layer[]) => JSON.stringify([name, layers]);

class BackgroundDraft {
	name = $state('');
	/** The Library background it was opened from or saved as. */
	editing = $state<string>();
	readonly list = new LayerList(START);
	#loading: Promise<void> | undefined;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#waiting: string | undefined;

	readonly #saved = $derived(this.editing ? libraryBackgrounds.get(this.editing) : undefined);
	/** Whether the Library has it exactly as it is here. */
	readonly isSaved = $derived.by(() => {
		const saved = this.#saved;
		return (
			saved?.scene.kind === 'layers' &&
			textOf(saved.name, saved.scene.layers) === textOf(this.name.trim(), this.list.layers)
		);
	});
	readonly isEditing = $derived(this.#saved !== undefined);
	/** Nothing in it that would be missed. */
	readonly untouched = $derived(
		!this.editing && textOf(this.name.trim(), this.list.layers) === textOf('', START)
	);
	/** Whether it can be saved: within what a background may hold. */
	readonly ready = $derived(this.list.ready);

	/** Reads what this device kept, once. */
	load(): Promise<void> {
		this.#loading ??= Promise.all([
			libraryBackgrounds.load(),
			kept
				.run('readonly', (s) => s.get(KEY) as IDBRequest<unknown>)
				.then((text) => typeof text === 'string' && this.#show(JSON.parse(text)))
				// Storage blocked, or a draft from another build: a new one.
				.catch(() => undefined)
		]).then(() => undefined);
		return this.#loading;
	}

	#show(raw: { name?: unknown; editing?: unknown; layers?: unknown }): void {
		// Whatever state it was left in: a shader half written, or over a limit.
		const read = readLayers(raw.layers, true);
		if (!read.ok) return;
		this.name = typeof raw.name === 'string' ? raw.name : '';
		this.editing = typeof raw.editing === 'string' ? raw.editing : undefined;
		this.list.open(read.layers);
	}

	#text = (): string =>
		JSON.stringify({ name: this.name, editing: this.editing, layers: this.list.layers });

	/** Keeps it on this device a moment after a change. Read in an effect, so each one counts. */
	keep(): void {
		this.#waiting = this.#text();
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => void this.keepNow(), WRITE_AFTER);
	}

	/** Writes a change still waiting to be kept, as the page is left. */
	async keepNow(): Promise<void> {
		clearTimeout(this.#timer);
		const text = this.#waiting;
		if (text === undefined) return;
		this.#waiting = undefined;
		await kept.run('readwrite', (s) => s.put(text, KEY)).catch(() => undefined);
	}

	/** Opens a Library background made of layers. */
	open({ id, name, scene }: BackgroundFile): void {
		if (scene.kind === 'layers') this.#show({ name, editing: id, layers: scene.layers });
	}

	/** Starts a new one. */
	clear(): void {
		this.name = '';
		this.editing = undefined;
		this.list.open(START);
	}

	/**
	 * Saves it in the Library, over the one it was opened from, or as a new one. One that came
	 * from the Workshop is always saved as a copy, since its next version would replace changes.
	 */
	async save(asNew = false): Promise<BackgroundFile> {
		const name = this.name.trim().slice(0, MAX_BACKGROUND_NAME) || t('background-builder.unnamed');
		const over = !asNew && this.#saved && !this.#saved.id.startsWith('workshop-');
		const id = over ? this.editing! : artPackId(name, Math.random().toString(36).slice(2, 6));
		const read = readBackgroundFile({
			id,
			name,
			scene: { kind: 'layers', layers: this.list.layers }
		});
		if (!read.ok) throw new Error(`${read.where} ${read.problem}`);
		await libraryBackgrounds.add(read.file);
		this.name = name;
		this.editing = id;
		// At once: a draft kept from before the save would open as one with changes.
		this.#waiting = this.#text();
		await this.keepNow();
		return read.file;
	}
}

export const backgroundDraft = new BackgroundDraft();
