import type { ComputerSystem } from '#lib/core/protocol/app-files.ts';
import type { MessageKey } from '#lib/i18n/catalog.ts';

/** A file on the Downloads page. */
export interface Kept {
	path: string;
	/** What it is called once downloaded. */
	saved: string;
	/** Whose it is, for its icon. */
	system: ComputerSystem;
	name: string;
	/** Its name on a button beside the version's other files. */
	short: MessageKey;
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
	files: (Kept & { size: number; hash?: string })[];
}

/** A version as a row shows it: its day, or a word for it. */
export interface SomeVersion {
	version?: string;
	at?: string;
	when?: string;
	files: (Kept & { size?: number; hash?: string })[];
}

/** A file of ours that a download can be checked against. */
export interface Known {
	/** Which file it is, with its version. */
	name: string;
	size?: number;
	hash?: string;
}
