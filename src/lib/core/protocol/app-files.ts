import { BRAND } from '../brand.ts';

/**
 * Our own app's installers and updates (plan M205, programs/app), as the workflow that builds
 * them, the site and the app itself name them. Phones get theirs from their stores.
 */
export const APP_FILES = {
	/** Windows' installer, which is also its update. */
	windows: 'exe',
	/** The same app to unzip and run, which keeps its data beside it. */
	'windows-zip': 'zip',
	mac: 'dmg',
	/** What a Mac's app is replaced with. */
	'mac-update': 'tar.gz',
	/** For Ubuntu, Debian and Mint. */
	linux: 'deb'
} as const;
export type AppFile = keyof typeof APP_FILES;

/** The kinds of computer the app runs on. */
export type ComputerSystem = 'windows' | 'mac' | 'linux';

/**
 * A computer opens the app with it (programs/app/tauri.conf.json): `<scheme>://open/<page>`, or
 * `<scheme>://call/<room code>#<key>` to carry that room's call.
 */
export const APP_SCHEME = 'games.grim.saloon';

/** The newest one, or an older `version` of it. */
export const appFilePath = (file: AppFile, version?: string): string =>
	`/api/app/file/${file}${version ? `/${version}` : ''}`;

/** What it is called once downloaded. */
export const appFileName = (file: AppFile, version?: string): string =>
	`${BRAND.fileSlug}${version ? `-${version}` : ''}.${APP_FILES[file]}`;

/** Files' SHA-256s as `sha256sum -c` reads them, a line each; empty when none is known. */
export const checksumLines = (files: { saved: string; hash?: string }[]): string =>
	files.map(({ saved, hash }) => (hash ? `${hash}  ${saved}\n` : '')).join('');

/** What the Downloads page lists of the versions before the newest one. */
export const APP_VERSIONS_PATH = '/api/app/versions';
export interface AppVersion {
	version: string;
	/** When it was built, as an ISO date and time. */
	at: string;
	files: { file: AppFile; size: number; hash?: string }[];
}

/** The app's version, as the workflow sends each file. */
export const APP_VERSION_HEADER = 'App-Version';

/** A kept file's SHA-256 in hex, on any of our installers. */
export const FILE_HASH_HEADER = 'File-SHA256';

/** The public half of what the server signs updates with, as an app is built to know it. */
export const APP_KEY_PATH = '/api/app/key';

/** What an app asks for: `<this><its system>/<its version>`, in the updater's own words. */
export const APP_UPDATE_PATH = '/api/app/update/';
export const UPDATE_FILES: Record<string, AppFile> = {
	windows: 'windows',
	/** An unzipped copy: it swaps its own files for the zip's. */
	'windows-zip': 'windows-zip',
	darwin: 'mac-update'
};

/** `version` as numbers, or undefined when it isn't one of ours. */
function parts(version: string): number[] | undefined {
	return /^\d{1,9}\.\d{1,9}\.\d{1,9}$/.test(version) ? version.split('.').map(Number) : undefined;
}

export const isAppVersion = (version: string): boolean => !!parts(version);

/** Whether `next` comes after `now`; false when either can't be read. */
export function isNewer(next: string, now: string): boolean {
	const [a, b] = [parts(next), parts(now)];
	if (!a || !b) return false;
	const at = a.findIndex((n, i) => n !== b[i]);
	return at >= 0 && a[at] > b[at];
}
