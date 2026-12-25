/**
 * A script's other versions on a connector's site, and a script opened from its page's link
 * (Trevor, 2026-12-24: script sites become Workshop connectors, and keep both). The connector
 * says which address lists a script's versions and which holds one of them (`versions`); both are
 * on the site the connector reads, and only a script's number or a version's goes into them. The
 * link to a script's page is the connector's own `fields.page`.
 */
import { isObject } from '#lib/core/data/validate.ts';
import type { ConnectorFields } from './connector-search.ts';

export interface ConnectorVersions {
	/** The address of one script's versions, `{number}` standing for the script's number. */
	url: string;
	/** Which field of the answer holds them: each version, with a link or number for it. */
	list: string;
	/** The address of one version, `{id}` standing for the last number in what the list has. */
	script: string;
}

/** One version of a script, and its own number on the site. */
interface VersionId {
	version: string;
	id: number;
}

const MAX_URL = 300;
const NAME = /^[A-Za-z0-9_.-]{1,40}$/;
/** Version labels as sites write them ("1.0.0"), kept to safe characters. */
const VERSION = /^[\w.-]{1,32}$/;
const NUMBER = /^\d{1,9}$/;

/** Orders version labels such as "1.10.0" after "1.9.2"; text parts compare as text. */
export function compareVersions(a: string, b: string): number {
	const pa = a.split(/[.-]/);
	const pb = b.split(/[.-]/);
	for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
		const x = pa[i] ?? '';
		const y = pb[i] ?? '';
		const nx = /^\d+$/.test(x) ? Number(x) : NaN;
		const ny = /^\d+$/.test(y) ? Number(y) : NaN;
		const order = Number.isNaN(nx) || Number.isNaN(ny) ? x.localeCompare(y) : nx - ny;
		if (order !== 0) return order;
	}
	return 0;
}

/** An https address on `host` with `{name}` in its path or query, once, and no other braces. */
export function addressWith(raw: unknown, name: string, host: string): string | undefined {
	if (typeof raw !== 'string' || raw.length > MAX_URL) return undefined;
	const parts = raw.split(`{${name}}`);
	if (parts.length !== 2 || /[{}]/.test(parts.join(''))) return undefined;
	try {
		const url = new URL(parts.join('1'));
		const plain = url.protocol === 'https:' && !url.port && !url.username && !url.password;
		// The number may never be part of the site's name.
		return plain && url.hostname === host && new URL(parts[0]).hostname === host ? raw : undefined;
	} catch {
		return undefined;
	}
}

/** A connector's `versions`, cleaned up. `link` is the connector's own. */
export function readConnectorVersionsPart(
	raw: unknown,
	link: string,
	fields: ConnectorFields | undefined
): { ok: true; value: ConnectorVersions } | { ok: false; where: string; problem: string } {
	const no = (where: string, problem: string) => ({ ok: false, where, problem }) as const;
	if (!isObject(raw)) return no('versions', 'must be an object');
	if (!fields?.number || !fields.version) {
		return no('versions', 'needs fields.number and fields.version');
	}
	const { hostname } = new URL(link);
	const url = addressWith(raw.url, 'number', hostname);
	if (!url) return no('versions.url', `must be an https link to ${hostname} with {number} in it`);
	const script = addressWith(raw.script, 'id', hostname);
	if (!script) return no('versions.script', `must be an https link to ${hostname} with {id} in it`);
	if (typeof raw.list !== 'string' || !NAME.test(raw.list)) {
		return no('versions.list', 'must be a name of letters, numbers, dots, dashes and underscores');
	}
	return { ok: true, value: { url, list: raw.list, script } };
}

export const versionsAddress = (versions: ConnectorVersions, number: number): string =>
	versions.url.replace('{number}', String(number));

export const versionAddress = (versions: ConnectorVersions, id: number): string =>
	versions.script.replace('{id}', String(id));

/** The versions a site lists for one script, newest first. */
export function readVersionIds(raw: unknown, versions: ConnectorVersions): VersionId[] {
	const held = isObject(raw) ? raw[versions.list] : undefined;
	if (!isObject(held) || Array.isArray(held)) return [];
	return Object.entries(held)
		.flatMap(([version, value]): VersionId[] => {
			const text = typeof value === 'number' ? String(value) : value;
			const id = typeof text === 'string' ? /(\d+)\D*$/.exec(text.slice(-MAX_URL))?.[1] : undefined;
			return VERSION.test(version) && id && NUMBER.test(id) ? [{ version, id: Number(id) }] : [];
		})
		.sort((a, b) => compareVersions(b.version, a.version));
}

/** A script on a connector's site: its number there, and one of its versions. */
export interface SiteScript {
	number: number;
	version?: string;
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The script a link to its page names, read back through the connector's `fields.page`. Only for
 * a page address made of the script's number, or its number then its version, and nothing else.
 * The version may be left off, and `www.`, a query and what follows the version don't matter.
 */
export function scriptOfPage(
	fields: ConnectorFields | undefined,
	link: string
): SiteScript | undefined {
	const { page, number, version } = fields ?? {};
	if (!page?.startsWith('https://') || !number) return undefined;
	const [before, after, ...more] = page.split(`{${number}}`);
	if (after === undefined || more.length > 0) return undefined;
	const versioned = !!version && after.startsWith(`/{${version}}`);
	const rest = versioned ? after.slice(`/{${version}}`.length) : after;
	if (/[{}]/.test(before + rest)) return undefined;
	let url: URL;
	try {
		url = new URL(/^[a-z]+:\/\//i.test(link.trim()) ? link.trim() : `https://${link.trim()}`);
	} catch {
		return undefined;
	}
	const bare = (address: string) => address.replace(/^https?:\/\/(www\.)?/i, '');
	const at = bare(`${url.origin}${url.pathname}`);
	const start = bare(before);
	if (!at.startsWith(start)) return undefined;
	const match = new RegExp(
		`^(\\d{1,9})${versioned ? '(?:/([\\w.-]{1,32}))?' : escaped(rest.split('?')[0])}(?:/|$)`
	).exec(at.slice(start.length));
	if (!match) return undefined;
	return { number: Number(match[1]), ...(match[2] ? { version: match[2] } : {}) };
}
