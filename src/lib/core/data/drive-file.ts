/**
 * Scripts people keep in Google Drive: which file a link names, where its bytes are served, and
 * reading them. Drive doesn't answer browsers, so our server asks for the app.
 */
import { relaxJson } from './relaxed-json.ts';

export function driveViewUrl(fileId: string): string {
	return `https://drive.google.com/file/d/${fileId}/view`;
}

/**
 * Where a Drive file's bytes are served. Drive's old `uc?export=download` address now
 * redirects here; `confirm=t` skips the "can't scan for viruses" page.
 */
export function driveDownloadUrls(fileId: string): string[] {
	const id = encodeURIComponent(fileId);
	return [
		`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`,
		`https://drive.google.com/uc?export=download&id=${id}`
	];
}

/**
 * A downloaded Drive file as a script, or undefined when it isn't one (an HTML sign-in or
 * warning page, or not a list). Tolerates a byte-order mark and hand-edited JSON.
 */
export function readScriptFile(text: string): unknown[] | undefined {
	const body = text.replace(/^\uFEFF/, '').trim();
	if (!body.startsWith('[') && !body.startsWith('{')) return undefined;
	try {
		const json: unknown = JSON.parse(relaxJson(body));
		return Array.isArray(json) ? json : undefined;
	} catch {
		return undefined;
	}
}

const DRIVE_ID = /^[\w-]{10,}$/;

/** A Drive file id from a link, unwrapping Google Docs' `google.com/url?q=` redirect. */
export function driveFileId(href: string): string | undefined {
	let url: URL;
	try {
		url = new URL(href.replaceAll('&amp;', '&'));
	} catch {
		return undefined;
	}
	if (/(^|\.)google\.com$/.test(url.hostname) && url.pathname === '/url') {
		const target = url.searchParams.get('q');
		return target ? driveFileId(target) : undefined;
	}
	if (url.hostname !== 'drive.google.com') return undefined;
	const id = url.pathname.match(/\/file\/d\/([^/]+)/)?.[1] ?? url.searchParams.get('id');
	return id && DRIVE_ID.test(id) ? id : undefined;
}
