/**
 * The checksum of what you publish. Leave out `tests` if you send none, and `languages` too if
 * it holds no translations.
 * @param {unknown} file
 * @param {unknown} [tests]
 * @param {unknown} [languages]
 */
export async function checksum(file, tests, languages) {
	const bytes = new TextEncoder().encode(inOrder({ file, tests, languages }));
	const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
	return 'sha256-' + Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * JSON with no spaces and the keys of every object in order.
 * @param {any} value
 * @returns {string}
 */
function inOrder(value) {
	if (Array.isArray(value)) return `[${value.map(inOrder).join(',')}]`;
	if (value === null || typeof value !== 'object') return JSON.stringify(value);
	const keys = Object.keys(value)
		.filter((key) => value[key] !== undefined)
		.sort();
	return `{${keys.map((key) => `${JSON.stringify(key)}:${inOrder(value[key])}`).join(',')}}`;
}
