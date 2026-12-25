/**
 * JSON laid out to be read: two spaces a level, and any object or list that fits on one line
 * kept on it (Trevor, 2026-12-25, on a rule's file: "Lots of weird data in here"). It reads back
 * as the same value.
 */

/** The longest line an object or list is kept on. */
const WIDTH = 80;

const entriesOf = (value: object): [string, unknown][] =>
	Array.isArray(value)
		? value.map((v): [string, unknown] => ['', v])
		: Object.entries(value)
				.filter(([, v]) => v !== undefined)
				.map(([key, v]) => [`${JSON.stringify(key)}: `, v]);

function oneLine(value: unknown): string {
	if (typeof value !== 'object' || value === null) return JSON.stringify(value) ?? 'null';
	const items = entriesOf(value).map(([key, v]) => key + oneLine(v));
	if (Array.isArray(value)) return `[${items.join(', ')}]`;
	return items.length ? `{ ${items.join(', ')} }` : '{}';
}

function lines(value: unknown, indent: string, key: string): string[] {
	const short = indent + key + oneLine(value);
	const root = indent === '';
	if (typeof value !== 'object' || value === null || (!root && short.length <= WIDTH))
		return [short];
	const entries = entriesOf(value);
	if (!entries.length) return [short];
	const [open, close] = Array.isArray(value) ? '[]' : '{}';
	return [
		indent + key + open,
		...entries.flatMap(([k, v], i) => {
			const own = lines(v, `${indent}  `, k);
			if (i < entries.length - 1) own[own.length - 1] += ',';
			return own;
		}),
		indent + close
	];
}

export function shortJson(value: unknown): string {
	// As JSON has it: what `toJSON` gives, and nothing JSON can't say.
	return lines(JSON.parse(JSON.stringify(value)), '', '').join('\n');
}
