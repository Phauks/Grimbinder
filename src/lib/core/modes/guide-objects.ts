/**
 * The objects of a whole game's file, for the format guide: drawn from the specs its reader
 * checks, so a field added there appears in the guide with no further work.
 */
import type { FieldSpec, Variant } from '#lib/core/data/field-spec.ts';
import { aboutOf } from '#lib/core/data/guide-texts.ts';
import type { GuideField, GuideKind } from './guide-fields.ts';
import { specFields } from './setup-guide.ts';

/** One object of the file: where it sits (`game.election.words`), and its fields. */
export interface GuideObject {
	path: string;
	/** What the file holds there: one, a list, a list of lists of them, or one by key. */
	holds: 'object' | 'list' | 'lists' | 'byKey';
	about: string;
	fields: GuideField[];
	/** Its shapes by `kind`, each with fields of its own; none for an object of one shape. */
	kinds: GuideKind[];
}

/** What `spec` holds, out of its lists or keys. */
function heldIn(spec: FieldSpec): [GuideObject['holds'], FieldSpec] {
	if (spec.kind === 'byKey') return ['byKey', spec.of];
	if (spec.kind !== 'list') return ['object', spec];
	return spec.of.kind === 'list' ? ['lists', spec.of.of] : ['list', spec.of];
}

/** Every object inside one shape of a value, under a path that names the shape. */
const inShape = (path: string, { tag, label, spec }: Variant): GuideObject[] =>
	spec.kind === 'object'
		? spec.fields.flatMap((f) => specObjects(`${path} (${tag ?? label}).${f.key}`, f.spec))
		: [];

/** The object `spec` holds, itself or as each entry of a list, and every one inside it. */
export function specObjects(path: string, spec: FieldSpec): GuideObject[] {
	const [holds, item] = heldIn(spec);
	const about = aboutOf(spec) || aboutOf(item);
	if (item.kind === 'variants') {
		// Shapes told apart by `kind` are listed one by one; others by the field each has.
		const shapes = item.variants.flatMap(({ tag, spec: shape }) =>
			shape.kind === 'object' ? [{ tag, about: aboutOf(shape), fields: specFields(shape) }] : []
		);
		const kinds = shapes.flatMap(({ tag, about, fields }) =>
			tag ? [{ kind: tag, about, fields: fields.filter((f) => f.name !== 'kind') }] : []
		);
		const fields = shapes.flatMap((shape) =>
			shape.tag ? [] : shape.fields.map((f) => ({ ...f, required: false }))
		);
		return [
			{ path, holds, about, fields, kinds },
			...item.variants.flatMap((v) => inShape(path, v))
		];
	}
	if (item.kind !== 'object') return [];
	return [
		{ path, holds, about, fields: specFields(item), kinds: [] },
		...item.fields.flatMap((f) => specObjects(`${path}.${f.key}`, f.spec))
	];
}

/** Every object of a game's parts, outermost first, in the order a file is written. */
export const partObjects = (parts: Readonly<Record<string, { spec: FieldSpec }>>): GuideObject[] =>
	Object.entries(parts).flatMap(([part, { spec }]) => specObjects(`game.${part}`, spec));
