/**
 * Our own app's installers and updates for Windows and Mac (plan M205). The workflow that builds
 * them on `main` puts them here (.github/workflows/app.yml), and they are signed as they come, so
 * an app installs nothing we didn't build. The key is made here the first time it is needed and
 * never leaves, so there is no secret to set up; the app is built with its public half.
 */
import {
	APP_FILES,
	APP_KEY_PATH,
	APP_UPDATE_PATH,
	APP_VERSION_HEADER,
	appFilePath,
	isAppVersion,
	isNewer,
	UPDATE_FILES,
	type AppFile
} from '../src/lib/core/protocol/app-files.ts';
import { BRAND } from '../src/lib/core/brand.ts';
import { publicSigningKey, signFile } from './app-signing.ts';
import { fromWorkflow } from './github-proof.ts';
import { noStore, text } from './http.ts';
import type { PushEnv } from './push.ts';

export interface AppFilesEnv extends Pick<PushEnv, 'PUSH_KEYS'> {
	BUILD_FILES?: R2Bucket;
}

const keyOf = (env: AppFilesEnv) =>
	env.PUSH_KEYS.get(env.PUSH_KEYS.idFromName('app-updates')).updateKey();
const FILES = Object.keys(APP_FILES) as AppFile[];
const stored = (file: AppFile) => `app/${file}.${APP_FILES[file]}`;

async function put(request: Request, env: AppFilesEnv, url: URL, file: AppFile): Promise<Response> {
	if (!(await fromWorkflow(request, 'app.yml', url.origin))) return text('Not allowed', 403);
	const version = request.headers.get(APP_VERSION_HEADER) ?? '';
	if (!env.BUILD_FILES || !isAppVersion(version)) return text('Nothing to keep', 400);
	const bytes = await request.arrayBuffer();
	const signature = await signFile(await keyOf(env), bytes, version);
	await env.BUILD_FILES.put(stored(file), bytes, { customMetadata: { version, signature } });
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

/** `/api/app/…`; undefined for other paths. */
export async function handleAppFiles(
	request: Request,
	env: AppFilesEnv,
	url: URL
): Promise<Response | undefined> {
	const file = FILES.find((one) => appFilePath(one) === url.pathname);
	const asked = url.pathname === APP_KEY_PATH || url.pathname.startsWith(APP_UPDATE_PATH);
	if (!file && !asked) return undefined;
	if (file && request.method === 'PUT') return put(request, env, url, file);
	if (request.method !== 'GET' && request.method !== 'HEAD') return text('Method not allowed', 405);
	if (url.pathname === APP_KEY_PATH)
		return new Response(await publicSigningKey(await keyOf(env)), { headers: noStore });
	if (!file) return update(env, url);
	const kept = await env.BUILD_FILES?.get(stored(file));
	if (!kept) return text('Not found', 404);
	return new Response(kept.body, {
		headers: {
			...noStore,
			'Content-Type': 'application/octet-stream',
			'Content-Disposition': `attachment; filename="${BRAND.fileSlug}.${APP_FILES[file]}"`,
			'Content-Length': String(kept.size),
			[APP_VERSION_HEADER]: kept.customMetadata?.version ?? ''
		}
	});
}
