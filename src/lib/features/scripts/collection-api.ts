/**
 * Community script collections kept in a shared Google Doc, read by our Worker when the
 * Scripts page searches them, never bundled (Trevor, 2026-10-16). The first is The Carousel
 * Script Collection: each script has a "Script JSON" link to a Google Drive file. The Worker
 * reads the doc for those links and returns the scripts; the doc stays the credited source.
 * Shared by the app and the Worker (`worker/collections.ts`).
 */

import { driveFileId } from '#lib/core/data/drive-file.ts';
import { decodeEntities } from './script-tool-link.ts';

export const COLLECTIONS_API = '/api/collections';

export interface ScriptCollectionInfo {
	id: string;
	/** The Google Doc's id (from its address). */
	docId: string;
}

export const CAROUSEL_COLLECTION: ScriptCollectionInfo = {
	id: 'carousel',
	docId: '1U_OQJQXyp5p0yuRaqqd44zWwQYRjvrql9D-4xIogQK4'
};

export const COLLECTIONS: readonly ScriptCollectionInfo[] = [CAROUSEL_COLLECTION];

/** The doc as people open it, to credit it. */
export function collectionDocUrl(collection: ScriptCollectionInfo): string {
	return `https://docs.google.com/document/d/${collection.docId}/edit`;
}

/** The doc as plain HTML, which keeps its links. */
export function collectionExportUrl(collection: ScriptCollectionInfo): string {
	return `https://docs.google.com/document/d/${collection.docId}/export?format=html`;
}

/**
 * The doc's plain mobile view, read when the export has no script links (seen 2026-10-17:
 * the export answered with only an image while this view still listed every "Script JSON").
 */
export function collectionMobileUrl(collection: ScriptCollectionInfo): string {
	return `https://docs.google.com/document/d/${collection.docId}/mobilebasic`;
}

/** At most this many scripts from one doc; a collection far bigger isn't this kind of doc. */
const MAX_COLLECTION_SCRIPTS = 60;

/** The doc opened at one heading (`h.…` ids, as Google Docs writes them). */
export function collectionHeadingUrl(collection: ScriptCollectionInfo, heading?: string): string {
	return heading
		? `${collectionDocUrl(collection)}#heading=${heading}`
		: collectionDocUrl(collection);
}

export interface CollectionDocLink {
	fileId: string;
	/** The id of the heading the link sits under, so the script can link to its own section. */
	heading?: string;
	/** That heading's text: the script's name as the doc lists it. */
	title?: string;
	/** The Drive file its heading links as the script's PDF ("Script PDF"), if any. */
	pdf?: string;
}

const HEADING_ID = /^h\.[\w-]+$/;

/**
 * The Drive files a doc links as a script's JSON ("Script JSON"), in the doc's order, each
 * with the heading it sits under (Trevor, 2026-10-16: every script links to its source page)
 * and the PDF linked under that heading, for Print (Trevor, 2026-10-19; linked, never copied).
 */
export function readCollectionDoc(html: string): CollectionDocLink[] {
	const links: CollectionDocLink[] = [];
	const pdfs = new Map<string, string>();
	let heading: string | undefined;
	let title: string | undefined;
	const parts =
		/<h[1-6]\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h[1-6]>|<a\b[^>]*\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
	for (const match of html.matchAll(parts)) {
		if (match[1] !== undefined) {
			heading = HEADING_ID.test(match[1]) ? match[1] : undefined;
			title =
				decodeEntities(match[2].replace(/<[^>]+>/g, ' '))
					.replace(/\s+/g, ' ')
					.trim() || undefined;
			continue;
		}
		const text = match[4].replace(/<[^>]+>/g, '').trim();
		if (/\bpdf\b/i.test(text)) {
			const pdf = driveFileId(match[3]);
			if (pdf && heading && !pdfs.has(heading)) pdfs.set(heading, pdf);
			continue;
		}
		if (!/\bjson\b/i.test(text)) continue;
		const fileId = driveFileId(match[3]);
		if (!fileId || links.some((l) => l.fileId === fileId)) continue;
		links.push({ fileId, ...(heading ? { heading } : {}), ...(title ? { title } : {}) });
		if (links.length >= MAX_COLLECTION_SCRIPTS) break;
	}
	return links.map((link) => {
		const pdf = link.heading && pdfs.get(link.heading);
		return pdf ? { ...link, pdf } : link;
	});
}

export interface CollectionScript {
	/** The Drive file it came from, as people open it. */
	link: string;
	/** The collection doc at the script's own heading: its source page. */
	page: string;
	/** The script in TPI's format. */
	json: unknown[];
	/** The doc's PDF of it, as people open it on Drive. */
	pdf?: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The Worker's answer, checked; undefined when it isn't one. */
export function readCollectionList(body: unknown): CollectionScript[] | undefined {
	if (!isObject(body) || !Array.isArray(body.scripts)) return undefined;
	return body.scripts.flatMap((raw: unknown) =>
		isObject(raw) && typeof raw.link === 'string' && Array.isArray(raw.json)
			? [
					{
						link: raw.link,
						// A list cached before pages were sent links to the doc itself.
						page: typeof raw.page === 'string' ? raw.page : collectionDocUrl(CAROUSEL_COLLECTION),
						json: raw.json,
						...(typeof raw.pdf === 'string' && driveFileId(raw.pdf) ? { pdf: raw.pdf } : {})
					}
				]
			: []
	);
}
