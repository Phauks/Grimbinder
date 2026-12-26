/**
 * Puts the installers of the program that carries calls (programs/call-host) where Change call's
 * Download finds them. Runs in the workflow that builds them, on `main` only.
 *
 * `node scripts/put-call-host.ts <folder>`: the workflow's downloaded artifacts.
 */
import { programPath } from '../src/lib/core/sync/call-host.ts';
import { putInstallers } from './lib/put-installers.ts';

await putInstallers(process.argv[2], {
	[programPath('windows')]: '**/*-setup.exe',
	[programPath('mac')]: '**/*.dmg',
	[programPath('linux')]: '**/*.deb'
});
