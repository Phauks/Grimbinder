/** `/api/news…` for everyone and `/api/admin/news…` for the admins (core/news/news.ts). */
import {
	ADMIN_NEWS_API,
	ADMIN_NEWS_FILES_API,
	ADMIN_NEWS_REMOVE_API,
	isLive,
	liveNews,
	NEWS_API,
	newsFilePath,
	newsFiles,
	readSaveNews,
	savedNews,
	type AdminNewsList,
	type AdminNewsPost,
	type NewsList
} from '../../src/lib/core/news/news.ts';
import type { NewsAction } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import { sameOriginFile } from '../account/file-routes.ts';
import { getUser, readBody, sameOriginJson, type Env } from '../account/routes.ts';
import { isAdmin } from '../admins.ts';
import { noStore, text } from '../http.ts';
import { reportBox } from '../report-box.ts';
import { webhookNews } from '../webhooks/tell.ts';
import { dropFiles, finishUpload, giveNewsFile, putPart, startUpload } from './files.ts';
import { changePosts, readPosts } from './posts.ts';

export interface NewsEnv {
	/** Previews have none, so no news. */
	BUILD_FILES?: R2Bucket;
}

const FILE = newsFilePath('');
const UPLOAD = /^\/([^/]+)\/([^/]+)(?:\/(\d+))?$/;

const json = (value: unknown, headers: Record<string, string> = noStore) =>
	Response.json(value, { headers });
const refuse = (status: number, error: string) =>
	Response.json({ error }, { status, headers: noStore });
const BAD = () => refuse(400, 'Bad request');
const GONE = () => refuse(404, 'This post is gone.');

const listed = (posts: AdminNewsPost[]): Response =>
	json({ posts, now: Date.now() } satisfies AdminNewsList);

/** The post anyone may read with this id, for its link's preview. */
export async function livePost(env: NewsEnv, id: string) {
	const posts = env.BUILD_FILES ? await readPosts(env.BUILD_FILES) : [];
	return posts.find((post) => post.id === id && isLive(post, Date.now()));
}

async function files(request: Request, bucket: R2Bucket, url: URL): Promise<Response> {
	const rest = url.pathname.slice(ADMIN_NEWS_FILES_API.length);
	const [, file, upload, part] = UPLOAD.exec(rest) ?? [];
	try {
		if (request.method === 'PUT' && part) {
			if (!sameOriginFile(request, url)) return refuse(403, 'This request must come from the app.');
			const put = await putPart(bucket, { file, upload }, +part, await request.arrayBuffer());
			return put ? json(put) : BAD();
		}
		if (request.method !== 'POST' || part) return refuse(405, 'Method not allowed');
		if (!sameOriginJson(request, url)) return refuse(403, 'This request must come from the app.');
		const body = await readBody(request);
		if (file) return (await finishUpload(bucket, { file, upload }, body?.parts)) ? json({}) : BAD();
		const started = rest ? undefined : await startUpload(bucket, body?.type);
		return started ? json(started) : BAD();
	} catch (error) {
		// R2 throws at an upload it doesn't know, or parts it wasn't sent.
		console.error('news: file not kept', String(error));
		return refuse(502, "Couldn't save the file. Try again.");
	}
}

async function admin(request: Request, env: Env & NewsEnv, url: URL): Promise<Response> {
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	const bucket = env.BUILD_FILES;
	if (!bucket) return refuse(503, "This site doesn't keep news.");
	if (url.pathname.startsWith(ADMIN_NEWS_FILES_API)) return files(request, bucket, url);
	if (request.method === 'GET' && url.pathname === ADMIN_NEWS_API)
		return listed(await readPosts(bucket));
	if (request.method !== 'POST') return refuse(405, 'Method not allowed');
	if (!sameOriginJson(request, url)) return refuse(403, 'This request must come from the app.');

	const log = (action: NewsAction, reason: string) =>
		reportBox(env).addLog({ at: Date.now(), admin: auth.userId, action, reason });
	const body = await readBody(request);
	if (url.pathname === ADMIN_NEWS_REMOVE_API) {
		const id = body?.id;
		const done = await changePosts(bucket, (posts) =>
			posts.some((post) => post.id === id) ? posts.filter((post) => post.id !== id) : undefined
		);
		const old = done?.before.find((post) => post.id === id);
		if (!done || !old) return GONE();
		await dropFiles(bucket, newsFiles(old));
		await webhookNews(env).saved(old.id, null);
		await log('news-removed', old.title);
		return listed(done.after);
	}
	const asked = url.pathname === ADMIN_NEWS_API ? readSaveNews(body) : undefined;
	if (!asked) return BAD();
	const done = await changePosts(bucket, (posts) => savedNews(posts, asked, Date.now()));
	if (!done) return GONE();
	// What it showed before and doesn't now.
	const old = done.before.find((post) => post.id === asked.id);
	const kept = newsFiles(asked);
	await dropFiles(bucket, old ? newsFiles(old).filter((file) => !kept.includes(file)) : []);
	// One that was live already has been told of.
	if (!old || !isLive(old, Date.now())) {
		const ids = new Set(done.before.map(({ id }) => id));
		const post = done.after.find(({ id }) => (old ? id === old.id : !ids.has(id)));
		if (post) await webhookNews(env).saved(post.id, post.at);
	}
	await log('news-saved', asked.title);
	return listed(done.after);
}

/** Undefined for other paths. */
export async function handleNews(
	request: Request,
	env: Env & NewsEnv,
	url: URL
): Promise<Response | undefined> {
	const { pathname } = url;
	if (pathname === ADMIN_NEWS_API || pathname.startsWith(`${ADMIN_NEWS_API}/`))
		return admin(request, env, url);
	if (pathname.startsWith(FILE))
		return giveNewsFile(request, env.BUILD_FILES, pathname.slice(FILE.length));
	if (pathname !== NEWS_API) return undefined;
	if (request.method !== 'GET') return text('Method not allowed', 405);
	const posts = env.BUILD_FILES ? await readPosts(env.BUILD_FILES) : [];
	// Every open of the app asks, for the menu's count: a minute late costs nothing.
	return json({ posts: liveNews(posts, Date.now()) } satisfies NewsList, {
		'Cache-Control': 'public, max-age=60'
	});
}
