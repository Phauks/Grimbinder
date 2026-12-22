import { BUILD_FILES_PATH, INDEX_KEY, keptType, type KeptIndex } from './kept-build-index.ts';

/**
 * The app files of the last few builds, in the BUILD_FILES bucket, so that whichever version of
 * the Worker a request reaches can hand out a file of another (2026-12-22).
 *
 * For about half a minute each deploy, Cloudflare answers some requests from the old version and
 * some from the new, and a version serves only its own files
 * (developers.cloudflare.com/workers/versions-and-deployments/version-skew/). A first visit asks
 * for dozens of files, so it got some of them and no app. Each build puts its files here before it
 * deploys (scripts/keep-build-files.ts), all in one object, a pack, as R2 charges by the write;
 * the index says where each file lies in its pack.
 */

/** An index read this lately isn't read again, as a page asks for many files at once. */
const INDEX_FRESH_MS = 2000;
/**
 * Set once a read is done, never the read itself: a Worker's request must not wait for one that
 * another request started (developers.cloudflare.com/workers/runtime-apis/bindings/).
 */
let lastRead: { bucket: R2Bucket; at: number; index: KeptIndex } | undefined;

async function readIndex(bucket: R2Bucket): Promise<KeptIndex> {
	if (lastRead?.bucket === bucket && Date.now() - lastRead.at < INDEX_FRESH_MS)
		return lastRead.index;
	const object = await bucket.get(INDEX_KEY);
	const index = object ? await object.json<KeptIndex>() : [];
	lastRead = { bucket, at: Date.now(), index };
	return index;
}

async function findFile(bucket: R2Bucket, name: string): Promise<R2ObjectBody | null> {
	const build = (await readIndex(bucket)).find(({ files }) => Object.hasOwn(files, name));
	if (!build) return null;
	const [offset, length] = build.files[name]!;
	return bucket.get(build.pack, { range: { offset, length } });
}

/** The file from whichever kept build has it, as the static files answer; null when none does. */
export async function keptBuildFile(
	bucket: R2Bucket | undefined,
	path: string
): Promise<Response | null> {
	const type = keptType(path);
	if (!bucket || !type || !path.startsWith(BUILD_FILES_PATH)) return null;
	const name = path.slice(BUILD_FILES_PATH.length);
	const file = await findFile(bucket, name).catch(() => null);
	if (!file) return null;
	return new Response(file.body, {
		headers: {
			'Content-Type': type,
			// As static/_headers has it for build files: the name changes with the content.
			'Cache-Control': 'public, max-age=31536000, immutable',
			'X-Content-Type-Options': 'nosniff',
			'Referrer-Policy': 'strict-origin-when-cross-origin'
		}
	});
}
