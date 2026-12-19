/**
 * A connector someone shares in the Workshop (Trevor, 2026-12-18): another site's list of
 * scripts, added to Search's sources. Only data: a link to a JSON list, which our server
 * fetches for the app within fixed limits (`worker/workshop-connector.ts`), never code to run.
 * Every script it brings back is read by the app's own script checks before it is listed.
 */
import { isObject } from '#lib/core/data/validate.ts';
import { BRAND } from '#lib/core/brand.ts';

export interface ConnectorFile {
	id: string;
	name: string;
	/** What it reads: a list of scripts, for now. */
	reads: 'scripts';
	/** The https link to the list. */
	url: string;
}

/** One script a connector's list holds, before the app's script checks read it. */
export interface ConnectorScript {
	name: string;
	author: string;
	/** The script's JSON, as a script file holds it. */
	json: unknown[];
	/** A page about the script on the site, when the list names one. */
	page?: string;
}

/** What our server answers for a connector: the scripts its list held, and which version read it. */
export interface ConnectorList {
	version: number;
	scripts: ConnectorScript[];
}

export const MAX_CONNECTOR_NAME = 60;
export const MAX_CONNECTOR_URL = 500;
/** The most scripts one list may hold; a longer one is cut there. */
export const MAX_CONNECTOR_SCRIPTS = 500;
/** The largest list our server reads, in bytes. */
export const MAX_CONNECTOR_BYTES = 2_000_000;

/** Hosts a connector may not reach: our own, and numbers in place of a name. */
function refusedHost(host: string): boolean {
	const own = BRAND.domain.toLowerCase();
	return (
		host === own ||
		host.endsWith(`.${own}`) ||
		host === 'localhost' ||
		host.endsWith('.localhost') ||
		/^[\d.]+$/.test(host) ||
		host.startsWith('[') ||
		!host.includes('.')
	);
}

/** The link cleaned up, when a connector may fetch it: https, the usual port, a named host. */
export function connectorUrl(raw: unknown): string | undefined {
	if (typeof raw !== 'string' || raw.length > MAX_CONNECTOR_URL) return undefined;
	let url: URL;
	try {
		url = new URL(raw.trim());
	} catch {
		return undefined;
	}
	if (url.protocol !== 'https:' || url.port !== '' || url.username || url.password) {
		return undefined;
	}
	if (refusedHost(url.hostname.toLowerCase())) return undefined;
	url.hash = '';
	return url.href;
}

/** A shared connector file, cleaned up, or what is wrong with it. */
export function readConnectorFile(
	raw: unknown
): { ok: true; file: ConnectorFile } | { ok: false; where: string; problem: string } {
	if (!isObject(raw)) return { ok: false, where: '(file)', problem: 'a connector is an object' };
	if (typeof raw.id !== 'string' || raw.id === '') {
		return { ok: false, where: 'id', problem: 'must be text' };
	}
	const name = typeof raw.name === 'string' ? raw.name.trim() : '';
	if (!name || name.length > MAX_CONNECTOR_NAME) {
		return { ok: false, where: 'name', problem: `must be 1 to ${MAX_CONNECTOR_NAME} characters` };
	}
	if (raw.reads !== 'scripts') return { ok: false, where: 'reads', problem: 'must be "scripts"' };
	const url = connectorUrl(raw.url);
	if (!url) {
		return { ok: false, where: 'url', problem: 'must be an https link to another site' };
	}
	return { ok: true, file: { id: raw.id, name, reads: 'scripts', url } };
}

function line(value: unknown, max: number): string {
	return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** A script's own name and author, from its `_meta` entry. */
function metaOf(json: readonly unknown[]): { name: string; author: string } {
	const meta = json.find((entry) => isObject(entry) && entry.id === '_meta');
	return isObject(meta)
		? { name: line(meta.name, 120), author: line(meta.author, 120) }
		: { name: '', author: '' };
}

/**
 * The scripts a connector's list holds. The list is an array, or an object whose `scripts` is
 * one. Each entry is a script's JSON, or an object with the script under `script` (or `json`
 * or `content`) beside its `name`, `author` and `page`. Anything else is passed over.
 */
export function readConnectorScripts(raw: unknown): ConnectorScript[] {
	const list = Array.isArray(raw)
		? raw
		: isObject(raw) && Array.isArray(raw.scripts)
			? raw.scripts
			: [];
	const scripts: ConnectorScript[] = [];
	for (const entry of list) {
		if (scripts.length >= MAX_CONNECTOR_SCRIPTS) break;
		const json = Array.isArray(entry)
			? entry
			: isObject(entry)
				? [entry.script, entry.json, entry.content].find(Array.isArray)
				: undefined;
		if (!json || json.length === 0) continue;
		const meta = metaOf(json);
		const own = isObject(entry) && !Array.isArray(entry) ? entry : {};
		const page = connectorUrl(own.page);
		scripts.push({
			name: line(own.name, 120) || meta.name,
			author: line(own.author, 120) || meta.author,
			json,
			...(page ? { page } : {})
		});
	}
	return scripts;
}
