import { variantOf, type FieldSpec, type SpecValue } from './field-spec.ts';
import { isObject } from './validate.ts';

/**
 * `value` in the shape its spec describes, with whatever is missing or of another kind left
 * blank: empty text, 0, an empty list, the first choice. A file being written needn't read yet,
 * and the Game designer still has to draw it; the checker (`readSpec`) says what is wrong.
 */
export function filled<S extends FieldSpec>(spec: S, value: unknown): SpecValue<S> {
	return fill(spec, value) as SpecValue<S>;
}

function fill(spec: FieldSpec, value: unknown): unknown {
	switch (spec.kind) {
		case 'true':
			return true;
		case 'boolean':
			return value === true;
		case 'count':
		case 'number':
		case 'integer':
		case 'seconds':
			return typeof value === 'number' && Number.isFinite(value) ? value : 0;
		case 'string':
		case 'token':
		case 'character':
			return typeof value === 'string' ? value : '';
		case 'enum':
			return typeof value === 'string' && spec.values.includes(value) ? value : spec.values[0];
		case 'enums':
		case 'strings':
		case 'tokens':
			return listOf(value).filter((v) => typeof v === 'string');
		case 'numbers':
			return listOf(value).map((v) => fill({ kind: 'number' }, v));
		case 'list':
			return listOf(value).map((v) => fill(spec.of, v));
		case 'object': {
			const own = isObject(value) ? value : {};
			return Object.fromEntries(
				spec.fields.flatMap(({ key, spec: field, optional }) =>
					optional && own[key] === undefined ? [] : [[key, fill(field, own[key])]]
				)
			);
		}
		case 'byKey':
		case 'byToken':
		case 'byCharacter':
			return Object.fromEntries(
				Object.entries(isObject(value) ? value : {}).map(([key, v]) => [key, fill(spec.of, v)])
			);
		case 'variants': {
			const { spec: shape } = spec.variants[Math.max(0, variantOf(spec, value))]!;
			return fill(shape, value);
		}
		default:
			return value;
	}
}

const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
