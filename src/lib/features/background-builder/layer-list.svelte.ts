/**
 * The layers being worked on, in the Background builder and in a board's Customise dialog (M201):
 * a `LayerStack` whose shaders are checked as they are written.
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
import { LayerStack, type WorkLayer } from '#lib/ui/builder/layer-stack.svelte.ts';

export interface BackgroundWorkLayer extends WorkLayer<Layer> {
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

function checked(item: WorkLayer<Layer>): BackgroundWorkLayer {
	const problem = problemOf(item.layer);
	return { ...item, ...(problem ? { problem } : { drawn: item.layer }) };
}

export class LayerList extends LayerStack<Layer, BackgroundWorkLayer> {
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
	/** Whether the preview is of the night: while the chosen layer shows only then. */
	readonly night = $derived(this.chosen?.layer.shows === 'night');
	/** What is wrong with the chosen layer's shader. */
	readonly shaderProblem = $derived(this.chosen?.problem);

	constructor(layers: readonly Layer[]) {
		super(layers, MAX_LAYERS, checked);
	}

	/** Whether one more of `kind` would be over the most there may be. */
	full(kind: LayerKind): boolean {
		return (
			this.isFull ||
			this.layers.filter((l) => l.kind === kind).length >= (MOST_OF[kind] ?? MAX_LAYERS)
		);
	}

	/** Adds a layer of `kind` over the chosen one, and chooses it. */
	add(kind: LayerKind, picture?: string): void {
		if (!this.full(kind)) this.insert(layerFrom(kind, picture));
	}

	override get canCopy(): boolean {
		return !!this.chosen && !this.full(this.chosen.layer.kind);
	}

	/** Changes the chosen layer. */
	override change(
		to: Partial<Pick<Layer, 'name' | 'params' | 'picture' | 'shader' | 'shows'>>
	): void {
		const item = this.chosen;
		if (!item) return;
		const layer = { ...item.layer, ...to };
		const problem = to.shader ? problemOf(layer) : item.problem;
		this.replace({ ...item, layer, problem, drawn: problem ? item.drawn : layer });
	}

	/** The name a layer shows: its own, or its kind's while it has none. */
	static nameOf = (layer: Layer): string => layer.name.trim() || LAYERS[layer.kind].label;
}
