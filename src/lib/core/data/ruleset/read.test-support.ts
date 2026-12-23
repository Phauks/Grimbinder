/** What the tests of the game file readers share. */
type Json = Record<string, unknown>;

/** `file` with the value at each dotted path replaced, or taken out when undefined. */
export function changed(file: unknown, changes: Record<string, unknown>): Json {
	const copy = structuredClone(file) as Json;
	for (const [path, value] of Object.entries(changes)) {
		const keys = path.split('.');
		const last = keys.pop()!;
		const at = keys.reduce((node, key) => node[key] as Json, copy);
		if (value === undefined) delete at[last];
		else at[last] = value;
	}
	return copy;
}
