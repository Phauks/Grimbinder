/**
 * The layers being worked on, in the Background builder and in a board's Customise dialog (M201):
 * which one is chosen, which are hidden while someone works, and what can be done to the list.
 */
import { shaderCheck } from '#lib/core/backgrounds/shader-layer.ts';
import { compileProblem } from '#lib/features/board/moving/gl/shader-text.ts';
import {
	layerFrom,
	LAYERS,
	layersLimit,
	MAX_LAYERS,
	MOST_OF,
	type Layer,
	type LayerKind
} from '#lib/core/backgrounds/layers.ts';

export interface WorkLayer {
	/** Its own while it is worked on; a file has none. */
	key: number;
	layer: Layer;
	/** Left out of the preview, never out of what is saved. */
	hidden: boolean;
	/** What the preview draws: the layer, or for a shader that no longer works, how it last did. */
	drawn?: Layer;
	/** What is wrong with its shader. */
	problem?: ShaderProblem;
}

export interface ShaderProblem {
	line: number;
	problem: string;
}

/** What the check or the graphics card has against a layer's shader. */
function problemOf({ shader }: Layer): ShaderProblem | undefined {
	if (!shader) return undefined;
	const check = shaderCheck(shader);
	return check.ok ? compileProblem(shader) : { line: check.line, problem: check.problem };
}

export class LayerList {
	#next = 1;
	/** Every layer, bottom first, as a file holds them. */
	items = $state.raw<readonly WorkLayer[]>([]);
	#chosen = $state<number>();

	readonly layers = $derived(this.items.map((item) => item.layer));
	/** What the preview draws. */
	readonly shown = $derived(
		this.items.flatMap((item) => (item.hidden || !item.drawn ? [] : [item.drawn]))
	);
	/** What stops these layers from being saved, or undefined. */
	readonly limit = $derived(layersLimit(this.layers));
	/** Whether a shader in it can't be drawn as it is written now. */
	readonly broken = $derived(this.items.some((item) => item.problem));
	/** Whether it can be saved: within every limit, with every shader working. */
	readonly ready = $derived(!this.limit && !this.broken);
	readonly chosen = $derived(this.items.find((item) => item.key === this.#chosen));
	/** Whether the preview is of the night: while the chosen layer shows only then. */
	readonly night = $derived(this.chosen?.layer.shows === 'night');
	/** What is wrong with the chosen layer's shader. */
	readonly shaderProblem = $derived(this.chosen?.problem);
	readonly #at = $derived(this.items.findIndex((item) => item.key === this.#chosen));

	constructor(layers: readonly Layer[]) {
		this.open(layers);
	}

	#work = (layer: Layer): WorkLayer => {
		const problem = problemOf(layer);
		return {
			key: this.#next++,
			layer,
			hidden: false,
			...(problem ? { problem } : { drawn: layer })
		};
	};

	/** Starts on `layers`, with the top one chosen. */
	open(layers: readonly Layer[]): void {
		this.items = layers.map(this.#work);
		this.#chosen = this.items.at(-1)?.key;
	}

	choose(key: number): void {
		this.#chosen = key;
	}

	/** Whether one more of `kind` would be over the most there may be. */
	full(kind: LayerKind): boolean {
		return (
			this.items.length >= MAX_LAYERS ||
			this.layers.filter((l) => l.kind === kind).length >= (MOST_OF[kind] ?? MAX_LAYERS)
		);
	}

	/** Adds a layer of `kind` over the chosen one, and chooses it. */
	add(kind: LayerKind, picture?: string): void {
		if (!this.full(kind)) this.#insert(layerFrom(kind, picture));
	}

	/** A copy of the chosen layer, over it. */
	copy(): void {
		const { chosen } = this;
		if (chosen && !this.full(chosen.layer.kind)) this.#insert(chosen.layer);
	}

	#insert(layer: Layer): void {
		const item = this.#work(layer);
		this.items = this.items.toSpliced(this.#at + 1, 0, item);
		this.#chosen = item.key;
	}

	/** Changes the chosen layer. */
	change(to: Partial<Pick<Layer, 'name' | 'params' | 'picture' | 'shader' | 'shows'>>): void {
		const at = this.#at;
		if (at < 0) return;
		const item = this.items[at];
		const layer = { ...item.layer, ...to };
		const problem = to.shader ? problemOf(layer) : item.problem;
		this.items = this.items.with(at, {
			...item,
			layer,
			problem,
			drawn: problem ? item.drawn : layer
		});
	}

	toggle(key: number): void {
		this.items = this.items.map((item) =>
			item.key === key ? { ...item, hidden: !item.hidden } : item
		);
	}

	/** Whether the chosen layer can go up (1) or down (-1). */
	canMove(by: 1 | -1): boolean {
		return this.#at >= 0 && this.items[this.#at + by] !== undefined;
	}
	move(by: 1 | -1): void {
		if (!this.canMove(by)) return;
		const at = this.#at;
		this.items = this.items.with(at, this.items[at + by]).with(at + by, this.items[at]);
	}

	/** Takes the chosen layer out and chooses the one under it; the last one stays. */
	remove(): void {
		if (this.items.length < 2 || this.#at < 0) return;
		const at = this.#at;
		this.items = this.items.toSpliced(at, 1);
		this.#chosen = this.items[Math.max(0, at - 1)].key;
	}

	/** The name a layer shows: its own, or its kind's while it has none. */
	static nameOf = (layer: Layer): string => layer.name.trim() || LAYERS[layer.kind].label;
}
