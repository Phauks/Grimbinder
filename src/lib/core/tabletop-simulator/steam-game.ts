/**
 * A Tabletop Simulator game on the Steam Workshop (Trevor, 2027-01-01, picked "Both A and B now"):
 * the link a person pastes, and what Steam says of the item it names. Steam answers no browser
 * about an item, so our Worker asks (`worker/steam-game.ts`); the file itself goes straight from
 * Steam to the browser and never through us.
 */
import { isObject, objects } from './save-json.ts';

/** `POST` with `{ id }`, so the item's number isn't in our request logs: a `SteamGameAnswer`. */
export const STEAM_GAME_API = '/api/steam-game';

/** Tabletop Simulator's own number on Steam. */
const TABLETOP_SIMULATOR = 286160;
const ITEM = /^\d{6,20}$/;

/** Steam's own hosts for Workshop files; an address anywhere else is never passed on. */
const FILE_HOSTS = ['steamusercontent.com', 'steamusercontent-a.akamaihd.net'];

export interface SteamGame {
	id: string;
	name: string;
	/** The https address of its file, which any browser may read. */
	file: string;
	/** In bytes, as Steam keeps it. */
	size: number;
	/** When its maker last changed it, in milliseconds. */
	updated: number;
	/** The https address of its picture. */
	picture?: string;
}

export type SteamGameAnswer =
	| { game: SteamGame }
	/** `missing`: gone, private or hidden. `notGame`: another game's item, or a collection. */
	| { problem: 'missing' | 'notGame' };

export const isSteamItem = (id: string): boolean => ITEM.test(id);

/** The number of the Workshop item this link names. */
export function steamItem(link: string): string | undefined {
	const typed = link.trim();
	const address = /^https?:\/\//i.test(typed) ? typed : `https://${typed}`;
	if (!URL.canParse(address)) return undefined;
	const { hostname, pathname, searchParams } = new URL(address);
	if (hostname.replace(/^www\./, '') !== 'steamcommunity.com') return undefined;
	if (!/^\/(?:sharedfiles|workshop)\/filedetails\/?$/.test(pathname)) return undefined;
	const id = searchParams.get('id') ?? '';
	return isSteamItem(id) ? id : undefined;
}

/** An https address on one of Steam's own hosts. */
function onSteam(address: unknown): string | undefined {
	if (typeof address !== 'string' || !URL.canParse(address)) return undefined;
	const url = new URL(address);
	const { protocol, hostname, username, password, port } = url;
	if (protocol !== 'https:' || username || password || port) return undefined;
	return FILE_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`))
		? url.href
		: undefined;
}

/** Steam's answer about one item (`GetPublishedFileDetails`), read into ours. */
export function readSteamAnswer(json: unknown, id: string): SteamGameAnswer {
	const response = isObject(json) && isObject(json.response) ? json.response : {};
	const item = objects(response.publishedfiledetails).find((each) => each.publishedfileid === id);
	// 1 is found; 0 in `visibility` is everyone.
	if (!item || item.result !== 1 || item.visibility !== 0 || Number(item.banned) !== 0)
		return { problem: 'missing' };
	const file = onSteam(item.file_url);
	if (item.consumer_app_id !== TABLETOP_SIMULATOR || !file) return { problem: 'notGame' };
	const picture = onSteam(item.preview_url);
	return {
		game: {
			id,
			name: typeof item.title === 'string' ? item.title.trim() : '',
			file,
			size: Number(item.file_size) || 0,
			updated: (Number(item.time_updated) || 0) * 1000,
			...(picture ? { picture } : {})
		}
	};
}
