/**
 * The format guide's sections, drawn from the setup specs (`setup-spec.ts`): each section's
 * fields and kinds, with their wording, whether they are required and the values they take.
 * The guide on Import, its export and the Game designer's form all read these.
 */
import type { FieldSpec, ObjectField } from '#lib/core/data/field-spec.ts';
import { aboutOf } from '#lib/core/data/guide-texts.ts';
import { IDS, SEATED, TYPES, type GuideField, type GuideSection } from './guide-fields.ts';
import { SETUP_SPECS } from './setup-spec.ts';
import { GAME_PARTS, type GamePartKey } from '#lib/core/data/ruleset/parts/index.ts';
import type { FileSection } from './types.ts';

/** Fields every section has, which the guide describes once (`CITE`, `INSTRUCTIONS`). */
const SHARED = new Set(['kind', 'cite', 'instructions']);

/** How a value is written, in the guide's words. */
export function typeText(spec: FieldSpec): string {
	switch (spec.kind) {
		case 'string':
			return spec.picture ? 'picture' : 'text';
		case 'true':
		case 'boolean':
			return 'true or false';
		case 'count':
		case 'number':
		case 'integer':
			return 'whole number';
		case 'seconds':
			return 'seconds';
		case 'character':
			return 'character id';
		case 'enums': {
			const types: readonly string[] = TYPES;
			return spec.values.every((v) => types.includes(v))
				? 'list of character types'
				: 'list of text';
		}
		case 'strings':
			return 'list of text';
		case 'variants':
			return 'one of several shapes';
		case 'numbers':
			return 'list of whole numbers';
		case 'list': {
			const of = spec.of;
			if (of.kind === 'character') return IDS;
			if (of.kind === 'list' && of.of.kind === 'character') return 'list of lists of character ids';
			if (of.kind === 'count' || of.kind === 'number' || of.kind === 'integer')
				return 'list of whole numbers';
			if (of.kind === 'object' && keys(of) === 'title, url') return 'list of links';
			if (of.kind === 'variants') return 'list of objects';
			if (of.kind === 'object') return `list of { ${keys(of)} }`;
			return `list of ${typeText(of)}`;
		}
		case 'object': {
			const seated: readonly string[] = SEATED;
			if (spec.fields.every((f) => seated.includes(f.key))) return 'object of counts by type';
			return `{ ${keys(spec)} }`;
		}
		case 'byKey':
			return spec.of.kind === 'number' ? 'object of counts by type' : 'object';
		default:
			return 'text';
	}
}

const keys = (spec: Extract<FieldSpec, { kind: 'object' }>) =>
	spec.fields.map((f) => f.key).join(', ');

/** The values a field may take, when it is one of a few: its choices, or 0 to its highest number. */
function valuesOf(spec: FieldSpec): readonly string[] | undefined {
	if (spec.kind === 'enum' || spec.kind === 'enums') return spec.values;
	if (spec.kind === 'number' && spec.most !== undefined)
		return Array.from({ length: spec.most + 1 }, (_, n) => String(n));
	if (spec.kind === 'seconds') return spec.offers.map(String);
	return undefined;
}

/** What an object, or each object of a list, holds. */
function heldFields(spec: FieldSpec): GuideField[] | undefined {
	const object = spec.kind === 'list' ? spec.of : spec;
	return object.kind === 'object' ? specFields(object) : undefined;
}

function guideField(field: ObjectField): GuideField {
	const values = valuesOf(field.spec);
	const fields = heldFields(field.spec);
	return {
		name: field.key,
		type: typeText(field.spec),
		required: !field.optional,
		about: aboutOf(field.spec),
		...(values ? { values } : {}),
		...(fields ? { fields } : {})
	};
}

/** Every field of an object, as the guide lists them. */
export const specFields = (spec: Extract<FieldSpec, { kind: 'object' }>): GuideField[] =>
	spec.fields.map(guideField);

const ownFields = (spec: FieldSpec): GuideField[] =>
	spec.kind === 'object' ? specFields(spec).filter((f) => !SHARED.has(f.name)) : [];

/** One section of the guide, from its spec. */
export function guideSection(section: FileSection): GuideSection {
	return specSection(section, SETUP_SPECS[section]);
}

/** One part of a game, from its spec (`data/ruleset/parts/`), as the guide and builder show it. */
export function gamePartSection(part: GamePartKey): GuideSection {
	return specSection(part, GAME_PARTS[part].spec);
}

function specSection(section: GuideSection['part'], spec: FieldSpec): GuideSection {
	const list = spec.kind === 'list' || spec.kind === 'strings';
	const item = spec.kind === 'list' ? spec.of : spec;
	const kinds =
		item.kind === 'variants'
			? item.variants.map((v) => ({
					kind: v.tag ?? v.label,
					about: aboutOf(v.spec),
					fields: ownFields(v.spec)
				}))
			: [];
	return { part: section, list, about: aboutOf(spec), fields: ownFields(item), kinds };
}
