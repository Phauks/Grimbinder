import { describe, expect, it } from 'vitest';
import {
	ADMIN_NEWS_API,
	ADMIN_NEWS_FILES_API,
	ADMIN_NEWS_REMOVE_API,
	NEWS_API,
	NEWS_PART_BYTES,
	newsFilePath,
	type AdminNewsList,
	type NewsList,
	type NewsUpload,
	type NewsUploadPart,
	type SaveNews
} from '../../src/lib/core/news/news.ts';
import { ADMIN_LOG_API, type AdminLog } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import { ADMIN_EMAIL, Device, SITE, signedIn, testEnv } from '../testing/client.ts';
import { askedRange } from './files.ts';

const anyone = new Device();
const live = async () => ((await (await anyone.get(NEWS_API)).json()) as NewsList).posts;
const post = (title: string, at: SaveNews['at'], more: Partial<SaveNews> = {}): SaveNews => ({
	title,
	text: 'Words',
	at,
	...more
});

/** Signed in once, as codes are limited by the hour. */
let signedInOnce: ReturnType<typeof signedIn> | undefined;
async function newsroom() {
	const admin = await (signedInOnce ??= signedIn(ADMIN_EMAIL));
	const read = async (answer: Response) => (await answer.json()) as AdminNewsList;
	return {
		admin,
		list: async () => read(await admin.get(ADMIN_NEWS_API)),
		save: async (asked: SaveNews) => read(await admin.post(ADMIN_NEWS_API, asked)),
		remove: (id: string) => admin.post(ADMIN_NEWS_REMOVE_API, { id }),
		/** Sends a file in parts of `size`. */
		async upload(type: string, bytes: Uint8Array<ArrayBuffer>, size = NEWS_PART_BYTES) {
			const started = await admin.post(ADMIN_NEWS_FILES_API, { type });
			const { file, upload } = (await started.json()) as NewsUpload;
			const path = `${ADMIN_NEWS_FILES_API}/${file}/${encodeURIComponent(upload)}`;
			const parts: NewsUploadPart[] = [];
			for (let from = 0; from < bytes.length; from += size) {
				const sent = await admin.fetch(`${path}/${parts.length + 1}`, {
					method: 'PUT',
					raw: bytes.slice(from, from + size),
					headers: { 'Content-Type': 'application/octet-stream' }
				});
				expect(sent.status).toBe(200);
				parts.push((await sent.json()) as NewsUploadPart);
			}
			expect((await admin.post(path, { parts })).status).toBe(200);
			return file;
		}
	};
}

it('is for admins to write and anyone to read', async () => {
	const { save, list } = await newsroom();
	const player = await signedIn('no-news-admin@example.com');
	for (const someone of [player, anyone]) {
		expect((await someone.get(ADMIN_NEWS_API)).status).toBe(404);
		expect((await someone.post(ADMIN_NEWS_API, post('Mine', 'now'))).status).toBe(404);
		expect((await someone.post(ADMIN_NEWS_REMOVE_API, { id: 'x' })).status).toBe(404);
		expect((await someone.post(ADMIN_NEWS_FILES_API, { type: 'mp4' })).status).toBe(404);
	}
	expect(await live()).toEqual([]);
	await save(post('Hello there', 'now'));
	expect(await live()).toMatchObject([{ id: 'hello-there', title: 'Hello there', text: 'Words' }]);
	expect((await list()).posts).toHaveLength(1);
});

it('keeps a scheduled post and a draft from everyone until they are live', async () => {
	const { save, remove, admin } = await newsroom();
	const soon = Date.now() + 60_000;
	await save(post('Later', soon));
	const { posts } = await save(post('Draft', null));
	expect(posts.map(({ id, at }) => [id, at])).toEqual(
		expect.arrayContaining([
			['later', soon],
			['draft', null]
		])
	);
	const seen = async () => (await live()).map(({ id }) => id);
	expect(await seen()).not.toEqual(expect.arrayContaining(['later']));
	// Its time passes: nothing runs, the list just says so.
	await save(post('Later', Date.now() - 1, { id: 'later' }));
	expect(await seen()).toContain('later');
	expect(await seen()).not.toContain('draft');

	expect((await remove('draft')).status).toBe(200);
	expect((await remove('draft')).status).toBe(404);
	expect((await admin.post(ADMIN_NEWS_API, post('Gone', 'now', { id: 'gone' }))).status).toBe(404);
	expect((await admin.post(ADMIN_NEWS_API, { title: 'Only a title' })).status).toBe(400);
	const { lines } = (await (await admin.post(ADMIN_LOG_API)).json()) as AdminLog;
	expect(lines.map(({ action, reason }) => [action, reason])).toEqual(
		expect.arrayContaining([
			['news-saved', 'Later'],
			['news-removed', 'Draft']
		])
	);
});

it('loses nothing when two are saved at once', async () => {
	const { save, list } = await newsroom();
	await Promise.all(['One', 'Two', 'Three'].map((title) => save(post(title, null))));
	expect((await list()).posts.map(({ id }) => id)).toEqual(
		expect.arrayContaining(['one', 'two', 'three'])
	);
});

describe('a file', () => {
	it('is sent in parts and played in stretches', async () => {
		const { upload } = await newsroom();
		const bytes = new Uint8Array(NEWS_PART_BYTES + 1000).map((_, i) => i % 251);
		const path = newsFilePath(await upload('mp4', bytes));

		const whole = await anyone.get(path);
		expect([whole.status, whole.headers.get('Content-Type')]).toEqual([200, 'video/mp4']);
		expect((await whole.arrayBuffer()).byteLength).toBe(bytes.length);

		const from = NEWS_PART_BYTES - 5;
		const some = await anyone.get(path, { Range: `bytes=${from}-${from + 9}` });
		expect(some.status).toBe(206);
		expect(some.headers.get('Content-Range')).toBe(`bytes ${from}-${from + 9}/${bytes.length}`);
		expect(new Uint8Array(await some.arrayBuffer())).toEqual(bytes.slice(from, from + 10));

		const past = await anyone.get(path, { Range: `bytes=${bytes.length}-` });
		expect([past.status, past.headers.get('Content-Range')]).toEqual([
			416,
			`bytes */${bytes.length}`
		]);
	});

	it('goes with its post, or when another takes its place', async () => {
		const { upload, save, remove } = await newsroom();
		const words = new TextEncoder().encode('WEBVTT');
		const [one, two, video] = [
			await upload('jpg', words),
			await upload('jpg', words),
			await upload('mp4', words)
		];
		const status = async (file: string) => (await anyone.get(newsFilePath(file))).status;
		const seconds = 60;
		await save(post('Watch', 'now', { picture: one, video: { file: video, seconds } }));
		await save(
			post('Watch', 'now', { id: 'watch', picture: two, video: { file: video, seconds } })
		);
		expect([await status(one), await status(two), await status(video)]).toEqual([404, 200, 200]);
		await remove('watch');
		expect([await status(two), await status(video)]).toEqual([404, 404]);
	});

	it('is only of the kinds a post has, from our own pages', async () => {
		const { admin } = await newsroom();
		expect((await admin.post(ADMIN_NEWS_FILES_API, { type: 'html' })).status).toBe(400);
		const started = await admin.post(ADMIN_NEWS_FILES_API, { type: 'jpg' });
		const { file, upload } = (await started.json()) as NewsUpload;
		const path = `${ADMIN_NEWS_FILES_API}/${file}/${encodeURIComponent(upload)}`;
		const put = (Origin: string) =>
			admin.fetch(`${path}/1`, {
				method: 'PUT',
				raw: new Uint8Array(3),
				headers: { 'Content-Type': 'application/octet-stream', Origin }
			});
		expect((await put('https://example.com')).status).toBe(403);
		expect((await put(SITE)).status).toBe(200);
		expect((await admin.post(path, { parts: [] })).status).toBe(400);
		expect((await anyone.get(newsFilePath('posts.json'))).status).toBe(404);
		expect((await testEnv.BUILD_FILES!.head('news/posts.json'))?.size).toBeGreaterThan(0);
	});

	it.each([
		[null, undefined],
		['bytes=0-', { from: 0, to: 99 }],
		['bytes=0-1', { from: 0, to: 1 }],
		['bytes=90-500', { from: 90, to: 99 }],
		['bytes=-10', { from: 90, to: 99 }],
		['bytes=-500', { from: 0, to: 99 }],
		['bytes=5-2', undefined],
		['bytes=0-1,5-6', undefined],
		['bytes=100-', 'none'],
		['bytes=-0', 'none']
	])('of 100 bytes, asked for %s', (header, range) => {
		expect(askedRange(header, 100)).toEqual(range);
	});
});
