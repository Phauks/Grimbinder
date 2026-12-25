/**
 * The pictures of an exported Tabletop Simulator table (Trevor, 2026-12-25: "Yes, under
 * private links"). Tabletop Simulator loads pictures from links, so the account's own cards and
 * tokens are kept online at addresses nobody can guess, until it deletes them or the account.
 *
 *   PUT    /api/account/table-pictures/<sha-256>   the picture      -> 200 TablePictureAnswer
 *   DELETE /api/account/table-pictures             all of its own   -> 200
 *   GET    /api/table-pictures/<folder>/<sha-256>  anyone with it   -> 200 the picture
 */

export const TABLE_PICTURES_API = '/api/account/table-pictures';
const PUBLIC = '/api/table-pictures/';

/** A card is about 100 KB; the picture check reads no more than this. */
export const MAX_TABLE_PICTURE_BYTES = 1_000_000;

/** Where an uploaded picture is served from, as a path on this site. */
export interface TablePictureAnswer {
	path: string;
}

export const tablePicturePath = (folder: string, hash: string): string =>
	`${PUBLIC}${folder}/${hash}`;

/** The picture a path names; undefined for any other path. */
export function parseTablePicturePath(
	pathname: string
): { folder: string; hash: string } | undefined {
	const match = /^\/api\/table-pictures\/([0-9a-f]{32})\/([0-9a-f]{64})$/.exec(pathname);
	return match ? { folder: match[1], hash: match[2] } : undefined;
}

/** The same from a link as it stands in a table's file, whichever address the site has. */
export function parseTablePictureLink(link: string): ReturnType<typeof parseTablePicturePath> {
	const text = link.trim();
	return parseTablePicturePath(URL.canParse(text) ? new URL(text).pathname : text);
}

/** The hash of an upload's path; undefined for any other path. */
export function uploadedPictureHash(pathname: string): string | undefined {
	const match = /^\/api\/account\/table-pictures\/([0-9a-f]{64})$/.exec(pathname);
	return match?.[1];
}

/** PNG or JPEG by its first bytes, the two Tabletop Simulator reads; undefined otherwise. */
export function tablePictureType(bytes: Uint8Array): 'image/png' | 'image/jpeg' | undefined {
	const starts = (magic: readonly number[]) => magic.every((byte, i) => bytes[i] === byte);
	if (starts([0x89, 0x50, 0x4e, 0x47])) return 'image/png';
	if (starts([0xff, 0xd8, 0xff])) return 'image/jpeg';
	return undefined;
}
