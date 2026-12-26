/**
 * For the workflow: whether an installed app replaces itself with the newest one when it's closed,
 * on Windows and Mac. Installs an older version, which asks this script for updates as a real one
 * asks the site, and hands it the installer the workflow has just built.
 *   node update-try.ts config                  makes a key, and prints what to build the old one with
 *   node update-try.ts try <old> <new> <version>   the two installers (on a Mac, .app and .tar.gz;
 *                                                  for an unzipped copy, its .exe and .zip)
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { APP_UPDATE_PATH } from '../../src/lib/core/protocol/app-files.ts';
import { makeSigningKey, publicSigningKey, signFile } from '../../worker/app-signing.ts';

const PORT = 8791;
const site = `http://127.0.0.1:${PORT}`;
const keyFile = join(tmpdir(), 'update-try.json');
const name = JSON.parse(readFileSync('tauri.conf.json', 'utf8')).productName as string;
const windows = process.platform === 'win32';
const run = (command: string, ...args: string[]) =>
	execFileSync(command, args, { encoding: 'utf8' }).trim();
const powershell = (line: string) => run('powershell', '-NoProfile', '-Command', line);

const [what, old, next, version] = process.argv.slice(2);
const unzipped = !!next?.endsWith('.zip');
const place = unzipped
	? old
	: windows
		? join(process.env.LOCALAPPDATA ?? '', name, 'saloon-app.exe')
		: join(homedir(), 'Applications', `${name}.app`);
const running = basename(place, '.exe');

const installed = () =>
	windows
		? powershell(`(Get-Item '${place}').VersionInfo.ProductVersion`)
		: run('defaults', 'read', join(place, 'Contents/Info.plist'), 'CFBundleShortVersionString');

function install(): void {
	if (unzipped) return;
	if (windows) return void powershell(`Start-Process -Wait -FilePath '${old}' -ArgumentList '/S'`);
	run('mkdir', '-p', join(homedir(), 'Applications'));
	run('ditto', old, place);
}

const open = () => (windows ? powershell(`Start-Process '${place}'`) : run('open', place));
/** As a person closes it: a program that is ended by force never gets to install anything. */
const close = () =>
	windows
		? powershell(`(Get-Process '${running}').CloseMainWindow()`)
		: run('osascript', '-e', `tell application "${place}" to quit`);

if (what === 'config') {
	const key = await makeSigningKey();
	writeFileSync(keyFile, JSON.stringify(key));
	const updater = {
		endpoints: [`${site}${APP_UPDATE_PATH}{{target}}/{{current_version}}`],
		pubkey: await publicSigningKey(key),
		dangerousInsecureTransportProtocol: true
	};
	console.log(JSON.stringify({ version: '0.0.1', plugins: { updater } }));
} else {
	const file = readFileSync(next);
	const key = JSON.parse(readFileSync(keyFile, 'utf8'));
	const signature = await signFile(key, new Uint8Array(file).buffer, version);
	let taken = false;
	const server = createServer((request, response) => {
		console.log('asked for', request.url);
		if (request.url?.startsWith(APP_UPDATE_PATH))
			return response
				.setHeader('Content-Type', 'application/json')
				.end(JSON.stringify({ version, signature, url: `${site}/file` }));
		response.end(file, () => (taken = true));
	}).listen(PORT, '127.0.0.1');

	install();
	if (!existsSync(place)) throw new Error(`Nothing was installed at ${place}`);
	console.log('installed', installed());
	open();
	for (let s = 0; !taken && s < 90; s++) await setTimeout(1000);
	if (!taken) throw new Error('The app never fetched its update');
	// It checks the signature first.
	await setTimeout(10_000);
	console.log('closing', close());
	let now = '';
	for (let s = 0; now !== version && s < 90; s++) {
		await setTimeout(1000);
		try {
			now = installed();
		} catch {
			// It is being replaced this moment.
		}
	}
	server.close();
	if (now !== version) throw new Error(`Still at ${now}, not ${version}`);
	open();
	await setTimeout(10_000);
	if (windows) powershell(`Get-Process '${running}'`);
	else run('pgrep', '-f', place);
	if (unzipped && !existsSync(join(dirname(place), 'data'))) throw new Error('Its data is gone');
	console.log('updated itself to', now, 'and opens');
	close();
	await setTimeout(5000);
}
