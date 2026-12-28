/**
 * What Search lists (Trevor, 2026-12-17, layout A): every kind of Workshop item, or one kind.
 * Scripts also searches the script sites, as Search always has. The kind is in the address
 * (`/workshop/search#kind=laurel`), so the menu always opens every kind (Trevor, 2026-12-25: "Always
 * opens on achievements, not all"), while Back and a reload keep the one being looked at.
 */
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import { WORKSHOP_KINDS, type WorkshopKind } from '#lib/core/workshop/workshop.ts';

export type SearchKind = 'all' | WorkshopKind;

/** The kind an address's hash names; every kind when it names none. */
export function searchKindIn(hash: string): SearchKind {
	const named = new URLSearchParams(hash.replace(/^#/, '')).get('kind');
	return WORKSHOP_KINDS.find((kind) => kind === named) ?? 'all';
}

/** The words an address's hash searches for: what was typed on Discover. */
export const searchTermIn = (hash: string): string =>
	new URLSearchParams(hash.replace(/^#/, '')).get('find') ?? '';

/** The one connector an address asks Scripts to search, by its item; '' for the usual sources. */
export const searchFromIn = (hash: string): string =>
	new URLSearchParams(hash.replace(/^#/, '')).get('from') ?? '';

/** Search's address, on one kind, with `term` typed and, for Scripts, one connector `from`. */
export function searchHref(kind: SearchKind, term = '', from = ''): ResolvedPathname {
	const asked = new URLSearchParams({
		...(kind === 'all' ? {} : { kind }),
		...(term.trim() ? { find: term.trim() } : {}),
		...(from ? { from } : {})
	}).toString();
	return `${resolve('/workshop/search')}${asked && `#${asked}`}` as ResolvedPathname;
}

/** Opens Search on one kind, for this visit only. */
export function openSearch(kind: SearchKind): void {
	void goto(searchHref(kind));
}
