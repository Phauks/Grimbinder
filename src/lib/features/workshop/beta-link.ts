/**
 * The link that opens a Workshop item with its beta code entered. The code is in the URL's
 * hash, which never reaches the server or its logs.
 */
import { workshopItemHref } from '#lib/core/workshop/workshop.ts';
import { readBetaCode } from '#lib/core/workshop/workshop-share.ts';

const HASH = '#beta=';

export const itemLink = (id: string): string => `${location.origin}${workshopItemHref(id)}`;

export const betaLink = (id: string, code: string): string => `${itemLink(id)}${HASH}${code}`;

/** The code in an address's hash; undefined without one. */
export const codeInHash = (hash: string): string | undefined =>
	hash.startsWith(HASH) ? readBetaCode(hash.slice(HASH.length)) : undefined;

/** As it is read out and typed, in two groups: "K7QW 4MNT". */
export const shownCode = (code: string): string => `${code.slice(0, 4)} ${code.slice(4)}`;
