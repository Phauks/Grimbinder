import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';

/** The Library with one item open: the item is in the hash, which never leaves this device. */
export const libraryItemHref = (key: string): ResolvedPathname =>
	`${resolve('/library')}#item=${encodeURIComponent(key)}` as ResolvedPathname;

/** The item such an address opens. */
export const libraryItemIn = (hash: string): string | undefined =>
	new URLSearchParams(hash.replace(/^#/, '')).get('item') ?? undefined;
