/** Writes the BSON that Steam keeps games in, for tests. */
const text = new TextEncoder();
export const int = (value: number) => [...new Uint8Array(new Int32Array([value]).buffer)];
export const double = (value: number) => [...new Uint8Array(new Float64Array([value]).buffer)];
export const named = (kind: number, name: string, value: number[]) => [
	kind,
	...text.encode(name),
	0,
	...value
];
export const string = (value: string) => {
	const bytes = [...text.encode(value)];
	return [...int(bytes.length + 1), ...bytes, 0];
};
export const doc = (...fields: number[][]) => {
	const body = fields.flat();
	return [...int(body.length + 5), ...body, 0];
};

/** A whole file as Steam serves it. */
export function writeBson(value: object): Uint8Array {
	const field = ([name, held]: [string, unknown]): number[] => {
		if (held === null) return named(0x0a, name, []);
		if (typeof held === 'string') return named(0x02, name, string(held));
		if (typeof held === 'boolean') return named(0x08, name, [Number(held)]);
		if (typeof held === 'number')
			return Number.isInteger(held)
				? named(0x10, name, int(held))
				: named(0x01, name, double(held));
		return named(Array.isArray(held) ? 0x04 : 0x03, name, [...writeBson(held as object)]);
	};
	return new Uint8Array(doc(...Object.entries(value).map(field)));
}
