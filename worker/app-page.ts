import { withLinkPreview } from '../src/lib/core/share/link-preview.ts';
import { keptBuildFile } from './kept-build-files.ts';
import { linkPreview, type PreviewEnv } from './link-preview.ts';

/**
 * The answer for an address no static file matches (`not_found_handling: "none"` in
 * wrangler.jsonc): the app's page, as every route is the same page. A room's or a scheduled
 * game's carries its own link preview (link-preview.ts).
 *
 * Except a build file, `/_app/`. A deploy takes a while to reach every Cloudflare location, so a
 * page from one build can ask a place that holds the other for its files
 * (developers.cloudflare.com/workers/versions-and-deployments/version-skew/). It comes from the
 * builds kept in the bucket (kept-build-files.ts). Without it there, a 404, which no browser
 * keeps, and `static/boot-failure.js` tries again: answered with the page, under build files' own
 * headers, the browser kept that for a year in the file's place and the app never started again.
 */
export async function appPage(
	request: Request,
	env: PreviewEnv & { ASSETS: Pick<Fetcher, 'fetch'>; BUILD_FILES?: R2Bucket },
	url: URL
): Promise<Response> {
	if (url.pathname.startsWith('/_app/')) {
		return (
			(await keptBuildFile(env.BUILD_FILES, url.pathname)) ??
			new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
		);
	}
	const page = new URL('/', url);
	const preview = await linkPreview(request, env, url);
	if (!preview) return env.ASSETS.fetch(new Request(page, request));
	// Asked for afresh: the browser's copy may be of the page without this preview.
	const plain = await env.ASSETS.fetch(new Request(page));
	const headers = new Headers(plain.headers);
	headers.delete('ETag');
	headers.delete('Content-Length');
	return new Response(withLinkPreview(await plain.text(), preview), {
		status: plain.status,
		headers
	});
}
