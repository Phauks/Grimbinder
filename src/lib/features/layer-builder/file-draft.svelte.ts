/**
 * What is on a layer builder (the Background builder, M201; the Laurel builder, M245), kept on
 * this device as it changes, in IndexedDB since layers may hold pictures. Save puts it in the
 * Library.
 */
import { artPackId } from '#lib/core/art/art-pack.ts';
import { idbStore, type IdbStore } from '#lib/ui/idb-store.ts';

const KEY = 'draft';
/** A change is written this soon, also while more keep coming. */
const WRITE_AFTER = 400;

interface Named {
	id: string;
	name: string;
}

/** What a builder makes: `F` as the Library holds it, `C` what of it is on the builder. */
export interface DraftKind<F extends Named, C> {
	/** The database this device keeps it in. */
	database: string;
	library: {
		get(id: string): F | undefined;
		load?(): Promise<unknown>;
		add(file: F): unknown;
	};
	maxName: number;
	/** What one saved without a name is called. */
	unnamed: () => string;
	/** What a new one starts from, so there is something to change. */
	start: C;
	/** What is on the builder now, as JSON may hold it. */
	now: () => C;
	/** Puts it on the builder; false when it can't be read, as one from another build. */
	show: (content: unknown) => boolean;
	/** What of a Library file goes on the builder. */
	contentOf: (file: F) => C | undefined;
	/** The file to save, over `old` when it is changed in place. Throws what stops it. */
	fileOf: (head: Named, content: C, old: F | undefined) => F;
	/** Whether what is here may be saved: within every limit. */
	ready: () => boolean;
}

const textOf = (name: string, content: unknown) => JSON.stringify([name, content]);

export class FileDraft<F extends Named, C> {
	readonly #kind: DraftKind<F, C>;
	readonly #kept: IdbStore;
	name = $state('');
	/** The Library file it was opened from or saved as. */
	editing = $state<string>();
	#loading: Promise<void> | undefined;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#waiting: string | undefined;

	constructor(kind: DraftKind<F, C>) {
		this.#kind = kind;
		this.#kept = idbStore(kind.database, 'draft');
	}

	readonly #saved = $derived.by(() =>
		this.editing ? this.#kind.library.get(this.editing) : undefined
	);
	/** Whether the Library has it exactly as it is here. */
	readonly isSaved = $derived.by(() => {
		const saved = this.#saved;
		const content = saved && this.#kind.contentOf(saved);
		return !!content && textOf(saved.name, content) === textOf(this.name.trim(), this.#kind.now());
	});
	readonly isEditing = $derived(this.#saved !== undefined);
	/** Nothing in it that would be missed. */
	readonly untouched = $derived.by(
		() =>
			!this.editing && textOf(this.name.trim(), this.#kind.now()) === textOf('', this.#kind.start)
	);
	readonly ready = $derived.by(() => this.#kind.ready());
	readonly maxName = $derived.by(() => this.#kind.maxName);

	/** Reads what this device kept, once. */
	load(): Promise<void> {
		this.#loading ??= Promise.all([
			this.#kind.library.load?.(),
			this.#kept
				.run('readonly', (s) => s.get(KEY) as IDBRequest<unknown>)
				.then((text) => {
					if (typeof text !== 'string') return;
					const { name, editing, content } = JSON.parse(text) as Record<string, unknown>;
					this.#show(
						typeof name === 'string' ? name : '',
						typeof editing === 'string' ? editing : undefined,
						content
					);
				})
				// Storage blocked, or a draft from another build: a new one.
				.catch(() => undefined)
		]).then(() => undefined);
		return this.#loading;
	}

	#show(name: string, editing: string | undefined, content: unknown): void {
		if (!this.#kind.show(content)) return;
		this.name = name;
		this.editing = editing;
	}

	#text = (): string =>
		JSON.stringify({ name: this.name, editing: this.editing, content: this.#kind.now() });

	/** Keeps it on this device a moment after a change. Read in an effect, so each one counts. */
	keep(): void {
		this.#waiting = this.#text();
		this.#timer ??= setTimeout(() => void this.keepNow(), WRITE_AFTER);
	}

	/** Writes a change still waiting to be kept, as the page is left. */
	async keepNow(): Promise<void> {
		clearTimeout(this.#timer);
		this.#timer = undefined;
		const text = this.#waiting;
		if (text === undefined) return;
		this.#waiting = undefined;
		await this.#kept.run('readwrite', (s) => s.put(text, KEY)).catch(() => undefined);
	}

	/** Opens a file from the Library. */
	open(file: F): void {
		this.#show(file.name, file.id, this.#kind.contentOf(file));
	}

	/** Starts a new one. */
	clear(): void {
		this.#show('', undefined, this.#kind.start);
	}

	/** The file of what is here, as Save would write it. Throws what stops it. */
	file(asNew = false): F {
		const name = this.name.trim().slice(0, this.#kind.maxName) || this.#kind.unnamed();
		const old = asNew || this.#saved?.id.startsWith('workshop-') ? undefined : this.#saved;
		const id = old?.id ?? artPackId(name, Math.random().toString(36).slice(2, 6));
		return this.#kind.fileOf({ id, name }, this.#kind.now(), old);
	}

	/**
	 * Saves it in the Library, over the one it was opened from, or as a new one. One that came
	 * from the Workshop is always saved as a copy, since its next version would replace changes.
	 */
	async save(asNew = false): Promise<F> {
		const file = this.file(asNew);
		await this.#kind.library.add(file);
		this.name = file.name;
		this.editing = file.id;
		// At once: a draft kept from before the save would open as one with changes.
		this.#waiting = this.#text();
		await this.keepNow();
		return file;
	}

	/** The Library's file of what is here, saving it first when it isn't there yet. */
	async saved(asNew = false): Promise<F> {
		return (this.isSaved && !asNew && this.#saved) || (await this.save(asNew));
	}
}
