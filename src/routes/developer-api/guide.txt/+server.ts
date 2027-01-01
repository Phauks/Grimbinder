import { apiGuideText } from '#lib/features/developers/call-text.ts';

/**
 * The guide as plain text at an address of its own (Trevor, 2027-01-01), written once by the
 * build, for AI agents and scripts that read a page without running it: the app's pages are
 * empty to them. Its address is `API_GUIDE_TEXT`.
 */
export const prerender = true;

export const GET = () =>
	new Response(apiGuideText('txt', false), {
		headers: { 'Content-Type': 'text/plain; charset=utf-8' }
	});
