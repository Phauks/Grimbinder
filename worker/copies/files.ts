/**
 * Where a copy's files are, in the R2 bucket `COPIES` (wrangler.data.jsonc):
 * `<copy id>/account/<account id>/account.json` with `0.json`, `1.json` and on for its documents,
 * `<copy id>/workshop.json`, `reports.json`, `history.json`, and `index.json`, written last, so
 * a copy that broke off is never listed. Each is gzipped JSON.
 */
export const accountFolder = (copy: string, id: string) => `${copy}/account/${id}`;
export const partFile = (copy: string, part: 'workshop' | 'reports' | 'history' | 'index') =>
	`${copy}/${part}.json`;

export async function writeFile(copies: R2Bucket, path: string, data: unknown): Promise<void> {
	const packed = new Response(JSON.stringify(data)).body!.pipeThrough(
		new CompressionStream('gzip')
	);
	// R2 takes a stream only when its length is known.
	await copies.put(path, await new Response(packed).arrayBuffer());
}

export async function readFile<T>(copies: R2Bucket, path: string): Promise<T | undefined> {
	const stored = await copies.get(path);
	if (!stored) return undefined;
	return new Response(stored.body.pipeThrough(new DecompressionStream('gzip'))).json<T>();
}
