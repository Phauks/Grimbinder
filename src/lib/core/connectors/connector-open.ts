/**
 * Lists that name scripts without holding them (Trevor, 2026-12-24: script sites become Workshop
 * connectors): each is loaded from its own address (`open`) when someone opens it. Only the script's id goes into that address,
 * and it can never leave the connector's site.
 */
import type { ConnectorFile } from './connector-file.ts';
import type { ConnectorFields } from './connector-search.ts';
import { addressWith, scriptOfPage, type SiteScript } from './connector-versions.ts';

/** Which script on a connector's site: by its id, or by its number and version. */
export type SiteScriptRef = SiteScript | { id: string };

const MAX_ID = 200;
const MAX_CHARACTERS = 100;
const CHARACTER = /^[\w-]{1,60}$/;

/** A script's id as `open` takes it: one or more folder names, never a way up out of them. */
export function cleanScriptId(raw: unknown): string | undefined {
	const text = typeof raw === 'number' ? String(raw) : raw;
	if (typeof text !== 'string' || text.length > MAX_ID) return undefined;
	const parts = text.replace(/^\/+|\/+$/g, '').split('/');
	const plain = parts.every(
		// eslint-disable-next-line no-control-regex
		(part) => part.trim() !== '' && !/^\.+$/.test(part) && !/[\\\u0000-\u001f]/.test(part)
	);
	return plain ? parts.join('/') : undefined;
}

const encodeId = (id: string) => id.split('/').map(encodeURIComponent).join('/');

function decode(text: string): string | undefined {
	try {
		return decodeURIComponent(text);
	} catch {
		return undefined;
	}
}

const bare = (address: string) => address.replace(/^https:\/\/(www\.)?/i, '');

/** The file an address ends in: `/script.json`. */
const FILE = /\/[\w-]+\.(?:json|html?)$/;

/**
 * The id inside an address made from `template`, where `{name}` stands for it. With `anyFile`, a
 * script kept in a folder of its own is known by any file there, or by the folder.
 */
function idInAddress(
	template: string,
	name: string,
	address: string,
	anyFile = false
): string | undefined {
	const parts = bare(template).split(`{${name}}`);
	if (parts.length !== 2 || /[{}]/.test(parts.join(''))) return undefined;
	const [before, usual] = parts;
	const at = bare(address);
	const folder = anyFile && FILE.exec(usual)?.index === 0 && !at.endsWith(usual);
	const after = folder ? (FILE.exec(at)?.[0] ?? '') : usual;
	if (!at.startsWith(before) || !at.endsWith(after)) return undefined;
	const inner = at.slice(before.length, at.length - after.length);
	return /[?#]/.test(inner) ? undefined : cleanScriptId(decode(inner));
}

/** A list's id for a script. One that holds the whole path to the script reads as the part in it. */
export function listedId(raw: unknown, open: string): string | undefined {
	if (typeof raw === 'string' && /^(https:\/|\/)/.test(raw)) {
		const address = raw.startsWith('/') && !raw.startsWith('//') ? new URL(open).origin + raw : raw;
		const inner = idInAddress(open, 'id', address);
		if (inner) return inner;
	}
	return cleanScriptId(raw);
}

/** Where one script is loaded from. */
export const openAddress = (open: string, id: string): string => open.replace('{id}', encodeId(id));

/** A connector's `open`, or undefined when it isn't an address on the connector's site. */
export const readConnectorOpen = (raw: unknown, link: string): string | undefined =>
	addressWith(raw, 'id', new URL(link).hostname);

/**
 * The name and author an id made of folders gives, for a list of paths only: `ana/Storm_Front`
 * is Storm Front by ana.
 */
export function namesInId(id: string): { name: string; author: string } {
	const parts = id.split('/');
	const name = parts[parts.length - 1].replace(/_+/g, ' ').trim();
	return { name, author: parts.length === 2 ? parts[0] : '' };
}

/** A script's page, from `fields.page`, with its id in the place of its field. */
export function pageOfId(fields: ConnectorFields, id: string): string | undefined {
	const { page, id: field } = fields;
	if (!field || !page?.startsWith('https://')) return undefined;
	const link = page.replace(`{${field}}`, encodeId(id));
	return link === page || /[{}]/.test(link) ? undefined : link;
}

/** The script a pasted link names on a connector's site: its page there, or its own address. */
export function linkedScript(
	file: Pick<ConnectorFile, 'fields' | 'open'> & { versions?: unknown },
	link: string
): SiteScriptRef | undefined {
	const { fields, versions, open } = file;
	const numbered = versions !== undefined && scriptOfPage(fields, link);
	if (numbered) return numbered;
	const text = link.trim();
	if (!open || !text) return undefined;
	const address = (/^https?:\/\//i.test(text) ? text : `https://${text}`)
		.replace(/^http:/i, 'https:')
		.replace(/#.*$/, '');
	// One of the two addresses may hold the other (`/s/{id}` and `/s/{id}/script.json`), so the
	// shorter id is the script's.
	const [id] = [
		fields?.id && fields.page?.startsWith('https://')
			? idInAddress(fields.page, fields.id, address, true)
			: undefined,
		idInAddress(open, 'id', address, true)
	]
		.filter((found) => found !== undefined)
		.sort((a, b) => a.length - b.length);
	return id ? { id } : undefined;
}

/** A list of character ids, or undefined when it isn't one. */
export function readCharacters(raw: unknown): string[] | undefined {
	if (!Array.isArray(raw) || raw.length > MAX_CHARACTERS) return undefined;
	return raw.every((id): id is string => typeof id === 'string' && CHARACTER.test(id))
		? raw
		: undefined;
}
