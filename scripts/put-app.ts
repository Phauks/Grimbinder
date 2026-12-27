/**
 * Puts the app's installers and updates for computers (programs/app) on the site. Runs in
 * the workflow that builds them, on `main` only.
 *
 * `node scripts/put-app.ts <folder> <version>`: the workflow's downloaded artifacts.
 */
import {
	APP_VERSION_HEADER,
	appFilePath,
	isAppVersion
} from '../src/lib/core/protocol/app-files.ts';
import { putInstallers } from './lib/put-installers.ts';

const [folder, version = ''] = process.argv.slice(2);
if (!isAppVersion(version)) throw new Error(`"${version}" isn't a version`);
await putInstallers(
	folder,
	{
		[appFilePath('windows')]: '**/*-setup.exe',
		[appFilePath('windows-zip')]: '**/*.zip',
		[appFilePath('mac')]: '**/*.dmg',
		[appFilePath('mac-update')]: '**/*.app.tar.gz',
		[appFilePath('linux')]: '**/*.deb'
	},
	{ [APP_VERSION_HEADER]: version }
);
