/** A value's shape (`FieldSpec`) written in one line, as the Helper's model is told it. */
import type { FieldSpec } from '#lib/core/data/field-spec.ts';
import { aboutOf } from '#lib/core/data/guide-texts.ts';

/** Deeper than any part goes, but for one that holds itself (a condition's `not`). */
const DEEPEST = 7;

const choices = (spec: { names?: Readonly<Record<string, string>> }, values: readonly string[]) =>
	values
		.map((value) => {
			const name = spec.names?.[value];
			return name && name !== value ? `"${value}"(${name})` : `"${value}"`;
		})
		.join('|');

/** What a setting means: its help line, or else what the guide says of it. */
export const meaningOf = (spec: FieldSpec): string => spec.about || aboutOf(spec);

/** `?` marks a setting that may be left out, and a comment says what a setting means. */
export function shapeText(spec: FieldSpec, inside: readonly FieldSpec[] = []): string {
	if (inside.includes(spec) || inside.length > DEEPEST) return '…';
	const within = [...inside, spec];
	const of = (sub: FieldSpec) => shapeText(sub, within);
	const about = inside.length > 0 && meaningOf(spec);
	return shape() + (about ? ` /*${about}*/` : '');

	function shape(): string {
		switch (spec.kind) {
			case 'true':
				return 'true';
			case 'boolean':
				return 'bool';
			case 'count':
				return 'int>0';
			case 'number':
				return spec.most === undefined ? 'int>=0' : `int 0-${spec.most}`;
			case 'integer':
				return 'int';
			case 'seconds':
				return `number 0-${spec.most} /*seconds*/`;
			case 'string':
				return 'text';
			case 'token':
				return 'REMINDER';
			case 'tokens':
				return '[REMINDER]';
			case 'strings':
				return '[text]';
			case 'numbers':
				return '[int]';
			case 'enum':
				return spec.open ? 'TYPE' : choices(spec, spec.values);
			case 'enums':
				return spec.open ? '[TYPE]' : `[${choices(spec, spec.values)}]`;
			case 'character':
				return 'CHARACTER_ID';
			case 'text':
				return 'any';
			case 'list':
				return `[${of(spec.of)}]`;
			case 'byToken':
				return `{REMINDER: ${of(spec.of)}}`;
			case 'byKey':
				return `{text: ${of(spec.of)}}`;
			case 'byCharacter':
				return `{CHARACTER_ID: ${of(spec.of)}}`;
			case 'object':
				return `{${spec.fields
					.filter((field) => !field.spec.official)
					.map((field) => `${field.key}${field.optional ? '?' : ''}: ${of(field.spec)}`)
					.join(', ')}}`;
			case 'variants':
				return spec.variants.map((variant) => of(variant.spec)).join(' OR ');
		}
	}
}
