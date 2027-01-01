/**
 * Layers being worked on, in a builder whose work is drawn from the bottom up (the Background
 * builder, M201; the Laurel builder, M245): which one is chosen, which are hidden meanwhile, and
 * what can be done to the list. What a layer is, and what else is kept with it, is the builder's.
 */
export interface WorkLayer<L> {
	/** Its own while it is worked on; a file has none. */
	key: number;
	layer: L;
	/** Left out of the preview, never out of what is saved. */
	hidden: boolean;
}

export class LayerStack<L extends object, I extends WorkLayer<L> = WorkLayer<L>> {
	#next = 1;
	readonly #most: number;
	readonly #work: (item: WorkLayer<L>) => I;
	/** Every layer, bottom first, as a file holds them. */
	items = $state.raw<readonly I[]>([]);
	#chosen = $state<number>();

	readonly layers = $derived(this.items.map((item) => item.layer));
	readonly chosen = $derived(this.items.find((item) => item.key === this.#chosen));
	readonly at = $derived(this.items.findIndex((item) => item.key === this.#chosen));
	/** Whether there are as many layers as there may be. */
	readonly isFull = $derived.by(() => this.items.length >= this.#most);

	/** `work` adds what this builder keeps with a layer. */
	constructor(
		layers: readonly L[],
		most: number,
		work: (item: WorkLayer<L>) => I = (item) => item as I
	) {
		this.#most = most;
		this.#work = work;
		this.open(layers);
	}

	#item = (layer: L): I => this.#work({ key: this.#next++, layer, hidden: false });

	/** Starts on `layers`, with the top one chosen. */
	open(layers: readonly L[]): void {
		this.items = layers.map(this.#item);
		this.#chosen = this.items.at(-1)?.key;
	}

	choose(key: number): void {
		this.#chosen = key;
	}

	/** Puts a layer over the chosen one, and chooses it. */
	insert(layer: L): void {
		if (this.isFull) return;
		const item = this.#item(layer);
		this.items = this.items.toSpliced(this.at + 1, 0, item);
		this.#chosen = item.key;
	}

	/** Changes the chosen layer. */
	change(to: Partial<L>): void {
		const item = this.chosen;
		if (item) this.replace({ ...item, layer: { ...item.layer, ...to } });
	}

	/** Puts back a layer with what is kept with it, in its place. */
	protected replace(item: I): void {
		this.items = this.items.map((was) => (was.key === item.key ? item : was));
	}

	toggle(key: number): void {
		this.items = this.items.map((item) =>
			item.key === key ? { ...item, hidden: !item.hidden } : item
		);
	}

	/** Whether the chosen layer can be copied. */
	get canCopy(): boolean {
		return !!this.chosen && !this.isFull;
	}
	/** A copy of the chosen layer, over it. */
	copy(): void {
		if (this.chosen && this.canCopy) this.insert(this.chosen.layer);
	}

	/** Whether the chosen layer can go up (1) or down (-1). */
	canMove(by: 1 | -1): boolean {
		return this.at >= 0 && this.items[this.at + by] !== undefined;
	}
	move(by: 1 | -1): void {
		if (!this.canMove(by)) return;
		const at = this.at;
		this.items = this.items.with(at, this.items[at + by]).with(at + by, this.items[at]);
	}

	/** Takes the chosen layer out and chooses the one under it; the last one stays. */
	remove(): void {
		if (this.items.length < 2 || this.at < 0) return;
		const at = this.at;
		this.items = this.items.toSpliced(at, 1);
		this.#chosen = this.items[Math.max(0, at - 1)].key;
	}
}
