/** Installers our server keeps: the app's (plan M205) and the call program's (plan M197). */
import {
	APP_VERSION_HEADER,
	APP_VERSIONS_PATH,
	FILE_HASH_HEADER,
	type AppVersion
} from '#lib/core/protocol/app-files.ts';
import { fetchWithTimeout } from './fetch.ts';

/** Follows a link as if it was pressed, which leaves this page where it is. */
export function follow(href: string, download = false): void {
	const link = document.createElement('a');
	link.href = href;
	if (download) link.download = '';
	document.body.append(link);
	link.click();
	link.remove();
}

const look = async (path: string): Promise<Response | undefined> => {
	const there = await fetchWithTimeout(path, { method: 'HEAD' }).catch(() => undefined);
	return there?.ok ? there : undefined;
};

/** What our server says of a file before anyone downloads it. */
export interface Installer {
	/** In bytes. */
	size?: number;
	version?: string;
	/** Its SHA-256, in hex. */
	hash?: string;
}

/** The file at `path`; nothing of it when our server can't say. */
export async function aboutInstaller(path: string): Promise<Installer> {
	const said = (await look(path))?.headers;
	return {
		size: Number(said?.get('Content-Length')) || undefined,
		version: said?.get(APP_VERSION_HEADER) || undefined,
		hash: said?.get(FILE_HASH_HEADER) || undefined
	};
}

/** The app's versions before the newest one; none when our server can't say. */
export async function olderVersions(): Promise<AppVersion[]> {
	const said = await fetchWithTimeout(APP_VERSIONS_PATH).catch(() => undefined);
	return said?.ok ? ((await said.json()) as AppVersion[]) : [];
}

/** Downloads the file at `path`; false when our server has none to give. */
export async function downloadInstaller(path: string): Promise<boolean> {
	// Asked first, as a download that fails says so nowhere but in the browser's own list.
	if (!(await look(path))) return false;
	follow(path, true);
	return true;
}
