/** Installers our server keeps: the app's (plan M205) and the call program's (plan M197). */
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

/** How big the file at `path` is, in bytes; undefined when our server can't say. */
export const installerSize = async (path: string): Promise<number | undefined> =>
	Number((await look(path))?.headers.get('Content-Length')) || undefined;

/** Downloads the file at `path`; false when our server has none to give. */
export async function downloadInstaller(path: string): Promise<boolean> {
	// Asked first, as a download that fails says so nowhere but in the browser's own list.
	if (!(await look(path))) return false;
	follow(path, true);
	return true;
}
