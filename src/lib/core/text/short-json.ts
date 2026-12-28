/**
 * JSON laid out to be read: two spaces a level, and any object or list that fits on one line
 * kept on it (Trevor, 2026-12-25, on a rule's file: "Lots of weird data in here"). It reads back
 * as the same value.
 */

/** The longest line an object or list is kept on. */
const WIDTH = 80;

/** Each entry's name, how the file writes it before the value, and the value. */
const entriesOf = (value: object): [string, string, unknown][] =>
	Array.isArray(value)
		? value.map((v): [string, string, unknown] => ['', '', v])
		: Object.entries(value)
				.filter(([, v]) => v !== undefined)
				.map(([key, v]) => [key, `${JSON.stringify(key)}: `, v]);

function oneLine(value: unknown): string {
	if (typeof value !== 'object' || value === null) return JSON.stringify(value) ?? 'null';
	const items = entriesOf(value).map(([, key, v]) => key + oneLine(v));
	if (Array.isArray(value)) return `[${items.join(', ')}]`;
	return items.length ? `{ ${items.join(', ')} }` : '{}';
}

/** One line of the layout, and where in the value it came from (keys and places in lists). */
export interface JsonLine {
	text: string;
	path: (string | number)[];
}

/** A long text of several lines, one line of the file to each of its own. */
function textLines(value: string, indent: string, key: string): string[] {
	const parts = value.split('\n').map((part) => JSON.stringify(part).slice(1, -1));
	return parts.map((part, i) => {
		const open = i === 0 ? `${indent}${key}"` : `${indent}  `;
		return `${open}${part}${i === parts.length - 1 ? '"' : '\\n'}`;
	});
}

function lines(
	value: unknown,
	indent: string,
	key: string,
	path: (string | number)[],
	splitText: boolean
): JsonLine[] {
	const short = indent + key + oneLine(value);
	const root = indent === '';
	const fits = !root && short.length <= WIDTH;
	if (splitText && !fits && typeof value === 'string' && value.includes('\n'))
		return textLines(value, indent, key).map((text) => ({ text, path }));
	if (typeof value !== 'object' || value === null || fits) return [{ text: short, path }];
	const entries = entriesOf(value);
	if (!entries.length) return [{ text: short, path }];
	const list = Array.isArray(value);
	const [open, close] = list ? '[]' : '{}';
	return [
		{ text: indent + key + open, path },
		...entries.flatMap(([name, k, v], i) => {
			const own = lines(v, `${indent}  `, k, [...path, list ? i : name], splitText);
			if (i < entries.length - 1) own[own.length - 1].text += ',';
			return own;
		}),
		{ text: indent + close, path }
	];
}

/**
 * `shortJson`'s lines, each with where it came from, for comparing two files. A text of several
 * lines too long for one is laid out line by line.
 */
export function shortJsonLines(value: unknown): JsonLine[] {
	// As JSON has it: what `toJSON` gives, and nothing JSON can't say.
	return lines(JSON.parse(JSON.stringify(value)), '', '', [], true);
}

export function shortJson(value: unknown): string {
	return lines(JSON.parse(JSON.stringify(value)), '', '', [], false)
		.map((line) => line.text)
		.join('\n');
}
