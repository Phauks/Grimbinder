/**
 * The links of moving between a browser and our own app (room-move.ts). On their own because every
 * page reads its address for one as it opens.
 */
/** What a link says it brings, for the other side to ask before it takes any of it. */
export interface Bringing {
	/** Their microphone or camera is on in the room's call. */
	mic?: boolean;
	camera?: boolean;
	/** They run the room, so its whole game comes. */
	runs?: boolean;
}

const HASH = /^#move=(\d{6})\.([0-9a-f]{64})(?:\.(m?c?r?))?$/;

/** The page that takes the seat, with the secret in the part of a link no server is sent. */
export function moveLink(
	code: string,
	secret: string,
	{ mic, camera, runs }: Bringing = {}
): string {
	const says = `${mic ? 'm' : ''}${camera ? 'c' : ''}${runs ? 'r' : ''}`;
	return `/#move=${code}.${secret}${says && `.${says}`}`;
}

export interface MoveOffered {
	code: string;
	secret: string;
	bringing: Bringing;
}

export function parseMoveHash(hash: string): MoveOffered | undefined {
	const [match, code, secret, says = ''] = hash.match(HASH) ?? [];
	if (!match) return undefined;
	const bringing = {
		mic: says.includes('m'),
		camera: says.includes('c'),
		runs: says.includes('r')
	};
	return { code, secret, bringing };
}

/** The page that says the game in room `code` went on in the other one. */
export const movedLink = (code: string): string => `/#moved=${code}`;

export const parseMovedHash = (hash: string): string | undefined =>
	hash.match(/^#moved=(\d{6})$/)?.[1];
