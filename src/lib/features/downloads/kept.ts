import type { MessageKey } from '#lib/i18n/catalog.ts';

/** A file on the Downloads page. */
export interface Kept {
	path: string;
	name: string;
	/** What kind of file it is. */
	file: MessageKey;
	get: () => Promise<boolean>;
	testid: string;
}

/** An older version of our own app, with the files kept of it. */
export interface PastVersion {
	version: string;
	/** When it was built, as an ISO date and time. */
	at: string;
	files: (Kept & { size: number })[];
}
