/**
 * The file a base64 `data:` address holds. Unpacked here rather than with `fetch`, which the
 * app's Content Security Policy (vite.config.ts) allows only for real addresses.
 */
export function dataUrlBlob(url: string): Blob {
	const [head, data] = url.split(',');
	const type = head.match(/^data:([^;]+)/)?.[1] ?? '';
	return new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type });
}
