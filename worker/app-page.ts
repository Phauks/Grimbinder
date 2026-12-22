import { keptBuildFile } from './kept-build-files.ts';

/**
 * The answer for an address no static file matches (`not_found_handling: "none"` in
 * wrangler.jsonc): the app's page, as every route is the same page.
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
	env: { ASSETS: Pick<Fetcher, 'fetch'>; BUILD_FILES?: R2Bucket },
	url: URL
): Promise<Response> {
	if (url.pathname.startsWith('/_app/')) {
		return (
			(await keptBuildFile(env.BUILD_FILES, url.pathname)) ??
			new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
		);
	}
	return env.ASSETS.fetch(new Request(new URL('/', url), request));
}
