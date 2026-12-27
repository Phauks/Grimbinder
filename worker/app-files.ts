/**
 * Our own app's installers for computers, and its updates for Windows and Mac (plan M205). The workflow that builds
 * them on `main` puts them here (.github/workflows/app.yml), and they are signed as they come, so
 * an app installs nothing we didn't build. The key is made here the first time it is needed and
 * never leaves, so there is no secret to set up; the app is built with its public half.
 */
import {
	APP_FILES,
	APP_KEY_PATH,
	APP_UPDATE_PATH,
	APP_VERSION_HEADER,
	APP_VERSIONS_PATH,
	appFilePath,
	isAppVersion,
	isNewer,
	UPDATE_FILES,
	type AppFile,
	type AppVersion
} from '../src/lib/core/protocol/app-files.ts';
import { BRAND } from '../src/lib/core/brand.ts';
import { publicSigningKey, signFile } from './app-signing.ts';
import { fromWorkflow } from './github-proof.ts';
import { noStore, text } from './http.ts';
import { giveFile, keepFile } from './kept-files.ts';
import type { PushEnv } from './push.ts';

export interface AppFilesEnv extends Pick<PushEnv, 'PUSH_KEYS'> {
	BUILD_FILES?: R2Bucket;
}

const keyOf = (env: AppFilesEnv) =>
	env.PUSH_KEYS.get(env.PUSH_KEYS.idFromName('app-updates')).updateKey();
const FILES = Object.keys(APP_FILES) as AppFile[];
const stored = (file: AppFile) => `app/${file}.${APP_FILES[file]}`;

/** Every version is kept apart too, for the Downloads page (Trevor, 2026-12-26), up to this many. */
const VERSIONS_KEPT = 20;
const PAST = 'app-versions/';
const past = (file: AppFile, version: string) => `${PAST}${version}/${file}.${APP_FILES[file]}`;

/** What is kept of every version, newest first. */
async function versions(bucket: R2Bucket): Promise<(AppVersion & { keys: string[] })[]> {
	const objects: R2Object[] = [];
	for (let cursor: string | undefined, more = true; more;) {
		const part = await bucket.list({ prefix: PAST, include: ['customMetadata'], cursor });
		objects.push(...part.objects);
		more = part.truncated;
		cursor = part.truncated ? part.cursor : undefined;
	}
	const found = new Map<string, AppVersion & { keys: string[] }>();
	for (const { key, size, uploaded, customMetadata } of objects) {
		const [version, name] = key.slice(PAST.length).split('/');
		const file = FILES.find((one) => name === `${one}.${APP_FILES[one]}`);
		if (!file) continue;
		const one = found.get(version) ?? { version, at: uploaded.toISOString(), files: [], keys: [] };
		one.files.push({ file, size, hash: customMetadata?.sha256 });
		one.keys.push(key);
		found.set(version, one);
	}
	return [...found.values()].sort((a, b) => (isNewer(a.version, b.version) ? -1 : 1));
}

async function put(request: Request, env: AppFilesEnv, url: URL, file: AppFile): Promise<Response> {
	if (!(await fromWorkflow(request, 'app.yml', url.origin))) return text('Not allowed', 403);
	const version = request.headers.get(APP_VERSION_HEADER) ?? '';
	if (!env.BUILD_FILES || !isAppVersion(version)) return text('Nothing to keep', 400);
	const bytes = await request.arrayBuffer();
	const signature = await signFile(await keyOf(env), bytes, version);
	await keepFile(env.BUILD_FILES, stored(file), bytes, { version, signature });
	// What a Mac's app updates itself with is no use to a person.
	if (file !== 'mac-update') {
		await keepFile(env.BUILD_FILES, past(file, version), bytes, { version });
		const old = (await versions(env.BUILD_FILES)).slice(VERSIONS_KEPT).flatMap(({ keys }) => keys);
		if (old.length) await env.BUILD_FILES.delete(old);
	}
	return new Response(null, { status: 204 });
}

/** The update for an app on `system` that is at `now`, or 204 when it has the newest. */
async function update(env: AppFilesEnv, url: URL): Promise<Response> {
	const [system, now] = url.pathname.slice(APP_UPDATE_PATH.length).split('/');
	const file = Object.hasOwn(UPDATE_FILES, system) ? UPDATE_FILES[system] : undefined;
	const { version = '', signature } =
		(file && (await env.BUILD_FILES?.head(stored(file))))?.customMetadata ?? {};
	if (!file || !signature || !isNewer(version, now ?? ''))
		return new Response(null, { status: 204, headers: noStore });
	return Response.json(
		{ version, signature, url: url.origin + appFilePath(file) },
		{ headers: noStore }
	);
}

/** The versions before the newest one. */
async function older(env: AppFilesEnv): Promise<AppVersion[]> {
	const all = env.BUILD_FILES ? await versions(env.BUILD_FILES) : [];
	return all.slice(1).map(({ version, at, files }) => ({ version, at, files }));
}

/** `/api/app/…`; undefined for other paths. */
export async function handleAppFiles(
	request: Request,
	env: AppFilesEnv,
	url: URL
): Promise<Response | undefined> {
	const file = FILES.find((one) => appFilePath(one) === url.pathname);
	const asked =
		url.pathname === APP_KEY_PATH ||
		url.pathname === APP_VERSIONS_PATH ||
		url.pathname.startsWith(APP_UPDATE_PATH);
	const [, name, version = ''] = /^\/api\/app\/file\/([^/]+)\/([^/]+)$/.exec(url.pathname) ?? [];
	const one = FILES.find((each) => each === name);
	if (one && isAppVersion(version))
		return giveFile(
			request,
			env.BUILD_FILES,
			past(one, version),
			`${BRAND.fileSlug}-${version}.${APP_FILES[one]}`,
			() => ({ [APP_VERSION_HEADER]: version })
		);
	if (!file && !asked) return undefined;
	if (file && request.method === 'PUT') return put(request, env, url, file);
	if (file)
		return giveFile(
			request,
			env.BUILD_FILES,
			stored(file),
			`${BRAND.fileSlug}.${APP_FILES[file]}`,
			({ version = '' }) => ({ [APP_VERSION_HEADER]: version })
		);
	if (request.method !== 'GET') return text('Method not allowed', 405);
	if (url.pathname === APP_VERSIONS_PATH)
		return Response.json(await older(env), { headers: noStore });
	if (url.pathname !== APP_KEY_PATH) return update(env, url);
	return new Response(await publicSigningKey(await keyOf(env)), { headers: noStore });
}
