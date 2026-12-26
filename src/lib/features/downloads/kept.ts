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
