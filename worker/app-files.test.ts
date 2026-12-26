import { env as testEnv } from 'cloudflare:test';
import { expect, it } from 'vitest';
import {
	APP_KEY_PATH,
	APP_UPDATE_PATH,
	APP_VERSION_HEADER,
	APP_VERSIONS_PATH,
	appFilePath,
	FILE_HASH_HEADER
} from '../src/lib/core/protocol/app-files.ts';
import { fromBase64 } from '../src/lib/core/codes/base64.ts';
import { keepFile } from './kept-files.ts';
import { handleAppFiles, type AppFilesEnv } from './app-files.ts';
import { makeSigningKey, publicSigningKey, signFile } from './app-signing.ts';

const env = testEnv as unknown as AppFilesEnv & { BUILD_FILES: R2Bucket };
const ask = async (path: string, init?: RequestInit) => {
	const url = new URL(`https://example.com${path}`);
	return (await handleAppFiles(new Request(url, init), env, url))!;
};
const read = (whole: string) => new TextDecoder().decode(fromBase64(whole)).split('\n');

it('signs a file and its version so the public key can tell', async () => {
	const key = await makeSigningKey();
	const file = new TextEncoder().encode('an installer');
	const [, signed, comment, whole] = read(await signFile(key, file.buffer, '1.0.12'));
	const [, line] = read(await publicSigningKey(key));
	const [mine, theirs] = [fromBase64(line), fromBase64(signed)];
	// Kind and id, the same on both.
	expect(mine.slice(0, 10)).toEqual(theirs.slice(0, 10));
	expect(comment).toBe('trusted comment: version:1.0.12');
	const raw = await crypto.subtle.importKey('raw', mine.slice(10), 'Ed25519', false, ['verify']);
	const good = (signature: Uint8Array<ArrayBuffer>, data: Uint8Array<ArrayBuffer>) =>
		crypto.subtle.verify('Ed25519', raw, signature, data);
	const signature = theirs.slice(10);
	expect(await good(signature, file)).toBe(true);
	expect(await good(signature, new TextEncoder().encode('another'))).toBe(false);
	const version = new TextEncoder().encode('version:1.0.12');
	const both = new Uint8Array([...signature, ...version]);
	expect(await good(fromBase64(whole), both)).toBe(true);
});

it('keeps one key', async () => {
	const key = await (await ask(APP_KEY_PATH)).text();
	expect(read(key)[0]).toBe('untrusted comment: minisign public key');
	expect(await (await ask(APP_KEY_PATH)).text()).toBe(key);
});

it('takes files only from the workflow that builds them', async () => {
	const put = await ask(appFilePath('windows'), {
		method: 'PUT',
		headers: { Authorization: 'Bearer a.b.c', [APP_VERSION_HEADER]: '1.0.1' },
		body: 'not the app'
	});
	expect(put.status).toBe(403);
	expect((await ask(appFilePath('windows'))).status).toBe(404);
});

it('offers an older app the newest version, and nothing to one that has it', async () => {
	expect((await ask(`${APP_UPDATE_PATH}windows/1.0.1`)).status).toBe(204);
	const bytes = new TextEncoder().encode('the app').buffer;
	await keepFile(env.BUILD_FILES, 'app/windows.exe', bytes, {
		version: '1.0.10',
		signature: 'c2lnbmVk'
	});
	const offered = await ask(`${APP_UPDATE_PATH}windows/1.0.9`);
	expect(await offered.json()).toEqual({
		version: '1.0.10',
		signature: 'c2lnbmVk',
		url: 'https://example.com/api/app/file/windows'
	});
	for (const other of [
		'windows/1.0.10',
		'windows/2.0.0',
		'windows/',
		'linux/1.0.1',
		'constructor/1'
	])
		expect((await ask(APP_UPDATE_PATH + other)).status).toBe(204);
	const file = await ask(appFilePath('windows'));
	expect(await file.text()).toBe('the app');
	expect(file.headers.get(APP_VERSION_HEADER)).toBe('1.0.10');
	// The Downloads page asks without downloading: `printf 'the app' | sha256sum`.
	const about = await ask(appFilePath('windows'), { method: 'HEAD' });
	expect(await about.text()).toBe('');
	expect(about.headers.get('Content-Length')).toBe('7');
	expect(about.headers.get(FILE_HASH_HEADER)).toBe(
		'ecf6410c21e70b6249f59badba275ed326c3043ff2a39f08b88373ead8932dbc'
	);
});

it('lists the versions before the newest, and gives each one', async () => {
	const keep = (version: string, file: string, bytes: string) =>
		keepFile(
			env.BUILD_FILES,
			`app-versions/${version}/${file}`,
			new TextEncoder().encode(bytes).buffer,
			{ version }
		);
	expect(await (await ask(APP_VERSIONS_PATH)).json()).toEqual([]);
	await keep('1.0.10', 'windows.exe', 'newest');
	await keep('1.0.9', 'windows.exe', 'before');
	await keep('1.0.9', 'mac.dmg', 'for a Mac');
	await keep('1.0.2', 'windows.exe', 'first');
	const said = await (await ask(APP_VERSIONS_PATH)).json<{ version: string; files: object[] }[]>();
	expect(said.map(({ version }) => version)).toEqual(['1.0.9', '1.0.2']);
	expect(said[0].files).toMatchObject([
		{ file: 'mac', size: 9 },
		{ file: 'windows', size: 6 }
	]);
	expect(await (await ask(appFilePath('windows', '1.0.9'))).text()).toBe('before');
	expect((await ask(appFilePath('windows', '1.0.3'))).status).toBe(404);
});
