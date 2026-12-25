/**
 * Scripts a Workshop collection links to on other sites (Trevor, 2026-12-24: "Link to each
 * script"): each loads from its own site when opened, as a pasted link does (`linked-open.ts`).
 * The collection only names it, credits its author and says where it is
 * (`core/workshop/bundle-file.ts`).
 */
import type { BundleFile, BundleScript } from '#lib/core/workshop/bundle-file.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { bloodstarPage } from './bloodstar-api.ts';
import { libraryConnectors } from './library-connectors.svelte.ts';
import type { ScriptSource } from './saved-scripts.ts';
import { resolveLink } from './script-links.ts';

/** A linked script, and its place in the published collection that lists it, if one does. */
export interface LinkedScript {
	name: string;
	link: string;
	from?: { item: string; version: number; place: number };
}

/** The version of a Workshop collection its scripts are listed by; none for one's own. */
export type LinkedFrom = { item: string; version: number } | undefined;

/** Every script a collection links to, in its order. */
export const linkedScripts = (
	{ scripts = [] }: Pick<BundleFile, 'scripts'>,
	from: LinkedFrom
): (BundleScript & LinkedScript)[] =>
	scripts.map((script, place) => ({ ...script, ...(from ? { from: { ...from, place } } : {}) }));

/** The site a script is on, as people know it. */
export function linkedSite(link: string): string {
	const target = resolveLink(link);
	if (target.kind === 'botcscripts') return t('scripts.sourceLabel.botc');
	if (target.kind === 'bloodstar') return t('scripts.sourceLabel.bloodstar');
	const connector = target.kind === 'connector' ? libraryConnectors.get(target.item) : undefined;
	return connector?.file.name ?? new URL(link).hostname.replace(/^www\./, '');
}

/** Its author and what the collection says of it, on one line; '' when it says neither. */
export const linkedLine = ({ author, note }: BundleScript): string =>
	[author ?? t('scripts.linked.unknownAuthor'), note].filter(Boolean).join(' · ');

/** Whether a script that came from `source` is the one at `link`, whichever version of it. */
export function isFromLink(source: ScriptSource, link: string): boolean {
	const target = resolveLink(link);
	switch (target.kind) {
		case 'botcscripts':
			return (
				source.kind === 'botcscripts' &&
				target.ref.kind === 'script' &&
				source.scriptId === target.ref.scriptId
			);
		case 'connector':
			return (
				source.kind === 'connector' &&
				source.item === target.item &&
				('id' in target ? source.id === target.id : source.number === target.number)
			);
		case 'bloodstar':
			return source.kind === 'link' && source.page === bloodstarPage(target.script);
		default:
			return source.kind === 'link' && source.url === link;
	}
}
