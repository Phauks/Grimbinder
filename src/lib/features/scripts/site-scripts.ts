/**
 * What a script's own site says of it, beside its JSON: the name and author a site keeps apart,
 * and the characters a list names without their abilities.
 */
import { isObject } from '#lib/core/data/validate.ts';

const MAX_ENTRIES = 60;

/**
 * A script's JSON with the site's name and author filled in where the JSON leaves them blank: a
 * script uploaded without them in its `_meta` would otherwise save without. Anything the JSON
 * already says is kept as it is; content not in the list format is returned unchanged.
 */
export function withSiteDetails(version: {
	name: string;
	author: string;
	content: unknown;
}): unknown {
	const { content } = version;
	if (!Array.isArray(content)) return content;
	const details: Record<string, string> = {};
	if (version.name.trim()) details.name = version.name.trim();
	if (version.author.trim()) details.author = version.author.trim();
	const at = content.findIndex((item) => isObject(item) && item.id === '_meta');
	const meta: Record<string, unknown> = at >= 0 ? (content[at] as Record<string, unknown>) : {};
	const blank = (key: string) => typeof meta[key] !== 'string' || !(meta[key] as string).trim();
	const missing = Object.fromEntries(Object.entries(details).filter(([key]) => blank(key)));
	if (Object.keys(missing).length === 0) return content;
	const filled = { ...meta, id: '_meta', ...missing };
	return at >= 0 ? content.map((item, i) => (i === at ? filled : item)) : [filled, ...content];
}

/** One character entry of a search result, as the script lists it. */
export interface ScriptEntry {
	id: string;
	/** Set for homebrew entries, which carry their own name and team. */
	name?: string;
	team?: string;
}

/** The characters a script's JSON lists, without abilities or night text. */
export function readEntries(content: unknown): ScriptEntry[] {
	if (!Array.isArray(content)) return [];
	const entries: ScriptEntry[] = [];
	for (const item of content) {
		if (entries.length >= MAX_ENTRIES) break;
		if (typeof item === 'string') entries.push({ id: item.slice(0, 40) });
		else if (isObject(item) && typeof item.id === 'string' && item.id !== '_meta') {
			const entry: ScriptEntry = { id: item.id.slice(0, 40) };
			if (typeof item.name === 'string') entry.name = item.name.slice(0, 60);
			if (typeof item.team === 'string') entry.team = item.team.slice(0, 20);
			entries.push(entry);
		}
	}
	return entries;
}
