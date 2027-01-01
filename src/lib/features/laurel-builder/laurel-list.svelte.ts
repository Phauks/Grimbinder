/** The laurel being made on the Laurel builder (M245): its layers, and the shapes drawn for them. */
import {
	laurelLayer,
	laurelLayersFile,
	laurelLayersProblem,
	LAUREL_LAYERS,
	MAX_LAUREL_LAYERS,
	MAX_LAUREL_SHAPES,
	readLaurelParts,
	type LaurelDrawing,
	type LaurelLayer,
	type LaurelLayerKind
} from '#lib/core/frames/laurel-layers.ts';
import type { Path } from '#lib/core/frames/path.ts';
import { isPiece, PIECES } from '#lib/core/frames/pieces.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { LayerStack } from '#lib/ui/builder/layer-stack.svelte.ts';

export class LaurelList extends LayerStack<LaurelLayer> {
	/** Every shape drawn here, also one no layer uses now; only those in use are saved. */
	shapes = $state.raw<LaurelDrawing['shapes']>({});

	/** What is saved. */
	readonly drawing = $derived<LaurelDrawing>({ layers: this.layers, shapes: this.#used() });
	/** What the preview draws. */
	readonly shown = $derived<LaurelDrawing>({
		layers: this.items.flatMap((item) => (item.hidden ? [] : [item.layer])),
		shapes: this.shapes
	});
	/** What stops it from being saved. */
	readonly problem = $derived(laurelLayersProblem(this.drawing));
	/** Whether another shape fits beside those in use. */
	readonly shapesFull = $derived(Object.keys(this.#used()).length >= MAX_LAUREL_SHAPES);

	constructor({ layers, shapes }: LaurelDrawing) {
		super(layers, MAX_LAUREL_LAYERS);
		this.shapes = shapes;
	}

	#used(): LaurelDrawing['shapes'] {
		const names = this.layers.map((layer) => layer.shape);
		return Object.fromEntries(Object.entries(this.shapes).filter(([id]) => names.includes(id)));
	}

	/** As its file holds it once read again, so one saved and not changed since is seen to be so. */
	content = (): Record<string, unknown> => {
		const file = laurelLayersFile(this.drawing);
		const read = readLaurelParts(file.layers, file.shapes);
		return read.ok ? laurelLayersFile(read.drawing) : file;
	};

	show({ layers, shapes }: LaurelDrawing): void {
		this.shapes = shapes;
		this.open(layers);
	}

	add(kind: LaurelLayerKind): void {
		this.insert(laurelLayer(kind));
	}

	/** Gives the chosen layer a new shape of their own. Over the most there may be, unused ones go. */
	addShape(path: Path): void {
		if (this.shapesFull) return;
		const kept = Object.keys(this.shapes).length < MAX_LAUREL_SHAPES ? this.shapes : this.#used();
		let n = 1;
		while (Object.hasOwn(kept, `shape-${n}`)) n++;
		this.shapes = { ...kept, [`shape-${n}`]: path };
		this.change({ shape: `shape-${n}` });
	}

	/** The name a layer shows: its own, or what it draws while it has none. */
	static nameOf = ({ kind, name, shape }: LaurelLayer): string =>
		name?.trim() ||
		(shape === undefined
			? LAUREL_LAYERS[kind].label
			: isPiece(shape)
				? PIECES[shape]
				: t('laurel-builder.ownShapeLayer'));
}
