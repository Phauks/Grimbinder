import {
	appFileName,
	appFilePath,
	checksumLines,
	type ComputerSystem
} from '#lib/core/protocol/app-files.ts';
import { BRAND } from '#lib/core/brand.ts';
import type { MessageKey } from '#lib/i18n/catalog.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { appDownloaded } from '#lib/ui/app-here.ts';
import { downloadFile } from '#lib/ui/download.ts';
import { downloadInstaller, olderVersions } from '#lib/ui/installer.ts';
import type { Kept, PastVersion, SomeVersion } from './kept.ts';

/** The files of our own app (plan M205), for Downloads and Older versions. */

/** This computer's system, from its browser. */
export function thisSystem(): ComputerSystem {
	if (/Windows/.test(navigator.userAgent)) return 'windows';
	return /Mac OS X|Macintosh/.test(navigator.userAgent) ? 'mac' : 'linux';
}

const ROWS = {
	windows: { name: 'downloads.windows', short: 'downloads.windows', file: 'downloads.exe' },
	'windows-zip': {
		name: 'downloads.zipName',
		short: 'downloads.zipWindows',
		file: 'downloads.zip'
	},
	mac: { name: 'downloads.macName', short: 'downloads.macName', file: 'downloads.dmg' },
	linux: { name: 'downloads.linux', short: 'downloads.linuxShort', file: 'downloads.deb' }
} as const;
type Row = keyof typeof ROWS;

const row = (id: Row, version?: string): Kept => ({
	path: appFilePath(id, version),
	saved: appFileName(id, version),
	system: id === 'windows-zip' ? 'windows' : id,
	name: (t as (key: MessageKey) => string)(ROWS[id].name),
	short: ROWS[id].short,
	file: ROWS[id].file,
	get: async () => {
		const got = await downloadInstaller(appFilePath(id, version));
		if (got) appDownloaded();
		return got;
	},
	testid: `download-app-${id}`
});

/** This computer's first. */
function rowIds(): Row[] {
	const system = thisSystem();
	return (Object.keys(ROWS) as Row[]).toSorted(
		(a, b) => Number(b.startsWith(system)) - Number(a.startsWith(system))
	);
}

/** The newest version's. */
export const newestFiles = (): Kept[] => rowIds().map((id) => row(id));

/** Every version before the newest; undefined when our server can't say. */
export async function readOlder(): Promise<PastVersion[] | undefined> {
	const ids = rowIds();
	return (await olderVersions())?.map(({ version, at, files: kept }) => ({
		version,
		at,
		files: ids.flatMap((id) => {
			const one = kept.find(({ file }) => file === id);
			return one ? [{ ...row(id, version), size: one.size, hash: one.hash }] : [];
		})
	}));
}

/** Whether any of a version's checksums is known. */
export const hasChecksums = ({ files }: SomeVersion): boolean => files.some(({ hash }) => hash);

/** Saves a version's checksums as a file (Trevor, 2026-12-28: "allow downloading of checksum file"). */
export function downloadChecksums({ version, files }: SomeVersion): void {
	const name = [BRAND.fileSlug, version, 'sha256'].filter(Boolean).join('-');
	downloadFile(`${name}.txt`, checksumLines(files), 'text/plain');
}
