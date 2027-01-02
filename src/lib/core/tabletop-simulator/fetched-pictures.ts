/**
 * Pictures of Tabletop Simulator tables that our server fetches for a signed-in person (Trevor,
 * 2027-01-01: "Yes, from sites we list"). These sites show a picture on any page, but don't let a
 * page read it, so it couldn't be copied. The server passes it on and keeps nothing.
 *
 * A site goes on the list only when its pictures are open to everyone and its terms don't rule
 * this out: Google Drive, Dropbox, Lensdump and Evernote stay off it for that reason.
 */

/** `POST` with a `PictureWanted`; answers with the picture. */
export const FETCHED_PICTURE_API = '/api/table-picture-fetch';

/** In the body, so no address of ours names the picture. */
export interface PictureWanted {
	link: string;
}

/** The exact hosts, as their links are written in tables. */
const SITES: ReadonlySet<string> = new Set([
	'files.dev4all.nl',
	'files.timwi.de',
	'i.cubeupload.com',
	'i.imgbox.com',
	'img.klrmngr.com',
	'u.cubeupload.com'
]);

/** Most sheets of cards are under 10 MB; the largest found on these sites is 10.1. */
export const MAX_FETCHED_BYTES = 30_000_000;

/** Whether our server is asked for the picture at this link. */
export function isFetchedForUs(link: unknown): link is string {
	if (typeof link !== 'string' || link.length > 2000 || !URL.canParse(link)) return false;
	const { protocol, hostname, port, username, password } = new URL(link);
	return protocol === 'https:' && !port && !username && !password && SITES.has(hostname);
}
