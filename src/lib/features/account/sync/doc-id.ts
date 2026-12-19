/**
 * Document ids for synced items: the server takes letters, digits, `_` and `-`, at most 64
 * (account-protocol.ts), and an item's own id may be longer or spelled otherwise.
 */
/** A short, stable hash for ids that don't fit a document id as they are. */
function hash(text: string): string {
	let h1 = 0xdeadbeef;
	let h2 = 0x41c6ce57;
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i);
		h1 = Math.imul(h1 ^ c, 2654435761);
		h2 = Math.imul(h2 ^ c, 1597334677);
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
	return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36);
}

const DOC_ID = /^[\w-]{1,64}$/;

/** A document id for `prefix` and an item's own id: as it is when it fits, else hashed. */
export function docIdFor(prefix: string, id: string): string {
	const plain = `${prefix}${id}`;
	return DOC_ID.test(plain) ? plain : `${prefix}h-${hash(id)}`;
}
