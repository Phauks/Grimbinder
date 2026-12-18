/**
 * What Search lists (Trevor, 2026-12-17, layout A): every kind of Workshop item, or one kind.
 * Scripts also searches the script sites, as Search always has. Remembered on the device.
 */
import { WORKSHOP_KINDS, type WorkshopKind } from '#lib/core/workshop/workshop.ts';
import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';

export type SearchKind = 'all' | WorkshopKind;

const KIND_KEY = 'grim-games:search:kind:v1';

export function storedSearchKind(): SearchKind {
	const stored = readStoredText(KIND_KEY);
	return WORKSHOP_KINDS.find((kind) => kind === stored) ?? 'all';
}

export function keepSearchKind(kind: SearchKind): void {
	writeStoredText(KIND_KEY, kind === 'all' ? undefined : kind);
}
