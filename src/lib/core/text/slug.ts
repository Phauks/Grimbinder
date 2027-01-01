/** An id made from a name, so that a page's link says what it is, such as `hello-there`. */

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_SLUG = 60;

/** Its length leaves room for the number of one that was taken. */
export const isSlug = (value: unknown): value is string =>
	typeof value === 'string' && value.length <= MAX_SLUG + 8 && SLUG.test(value);

/** `name` as an id, numbered where one has it already; `none` for a name with no plain letters. */
export function slugOf(name: string, taken: readonly string[], none: string): string {
	const words = name
		.normalize('NFKD')
		.replace(/[\u0300-\u036f'’]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.slice(0, MAX_SLUG)
		.replace(/^-+|-+$/g, '');
	const base = words || none;
	let id = base;
	for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
	return id;
}
