/** Cloudflare's limit on the keys of one write or delete. */
const KEYS_AT_ONCE = 128;

export async function putMany(
	storage: DurableObjectStorage,
	entries: readonly [string, unknown][]
): Promise<void> {
	for (let i = 0; i < entries.length; i += KEYS_AT_ONCE)
		await storage.put(Object.fromEntries(entries.slice(i, i + KEYS_AT_ONCE)));
}

export async function deleteMany(
	storage: DurableObjectStorage,
	keys: readonly string[]
): Promise<void> {
	for (let i = 0; i < keys.length; i += KEYS_AT_ONCE)
		await storage.delete(keys.slice(i, i + KEYS_AT_ONCE));
}
