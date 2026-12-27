/**
 * The brand's copies in files that can't import `src/lib/core/brand.ts`: the web app manifest,
 * the start-up failure screen, the page template, the Worker config, a workflow and an issue
 * form. `npm run brand:sync` writes them; `brand-files.test.ts` fails while one is out of date.
 * Each copy is one value in a known place, replaced where it stands so each file keeps its
 * own formatting and comments.
 */
import { BRAND, REPOSITORY_URL, SITE_URL } from '../../src/lib/core/brand.ts';

interface Copy {
	/** Matches the whole place, with the value as its `value` group. */
	place: RegExp;
	value: string;
}

/** Every file with a copy, by its path from the repository root. */
export const BRAND_COPIES: Record<string, Copy[]> = {
	'static/manifest.webmanifest': [
		{ place: /"name": "(?<value>[^"]*)"/, value: BRAND.name },
		{ place: /"short_name": "(?<value>[^"]*)"/, value: BRAND.shortName },
		{ place: /"description": "(?<value>[^"]*)"/, value: BRAND.description },
		{ place: /"src": "(?<value>[^"]*)", "sizes": "192x192"/, value: BRAND.icons.small },
		{ place: /"src": "(?<value>[^"]*)", "sizes": "512x512"/, value: BRAND.icons.large },
		{
			place: /"src": "(?<value>[^"]*)",\s*"sizes": "512x512",[^}]*"maskable"/,
			value: BRAND.icons.maskable
		}
	],
	'static/boot-failure.js': [
		{ place: /var APP_NAME = '(?<value>[^']*)'; \/\/ brand: name/, value: BRAND.name },
		{
			place: /var REPOSITORY_URL = '(?<value>[^']*)'; \/\/ brand: repository/,
			value: REPOSITORY_URL
		}
	],
	'src/app.html': [
		{
			place: /rel="apple-touch-icon" href="%sveltekit\.assets%(?<value>[^"]*)"/,
			value: BRAND.icons.appleTouch
		},
		// Until the page's own title replaces it.
		{ place: /<title>(?<value>[^<]*)<\/title>/, value: BRAND.name },
		{ place: /property="og:site_name" content="(?<value>[^"]*)"/, value: BRAND.name },
		{ place: /property="og:title" content="(?<value>[^"]*)"/, value: BRAND.name },
		{ place: /property="og:description"\s+content="(?<value>[^"]*)"/, value: BRAND.tagline },
		{
			place: /property="og:image" content="(?<value>[^"]*)"/,
			value: `${SITE_URL}${BRAND.icons.small}`
		}
	],
	'wrangler.jsonc': [
		// Production's and the previews' vars each name the sender.
		{
			place: /"ENVIRONMENT": "production",\s+"EMAIL_FROM": "(?<value>[^"]*)"/,
			value: BRAND.signInEmail
		},
		{
			place: /"ENVIRONMENT": "preview",\s+"EMAIL_FROM": "(?<value>[^"]*)"/,
			value: BRAND.signInEmail
		}
	],
	'.github/workflows/room-bots.yml': [
		{ place: /options: \[(?<value>[^\]]*)\]/, value: SITE_URL },
		{ place: /options: \[[^\]]*\]\n\s*default: (?<value>\S+)/, value: SITE_URL }
	],
	'programs/call-host/app/tauri.conf.json': [
		{ place: /"productName": "(?<value>[^"]*)"/, value: `${BRAND.shortName} Host` },
		{ place: /"title": "(?<value>[^"]*)"/, value: `${BRAND.shortName} Host` }
	],
	'programs/call-host/app/src/main.rs': [
		{ place: /const SITE: &str = "(?<value>[^"]*)"; \/\/ brand: site/, value: SITE_URL }
	],
	'programs/app/tauri.conf.json': [
		{ place: /"productName": "(?<value>[^"]*)"/, value: BRAND.shortName },
		{ place: /ipc\.localhost (?<value>[^"]*)"/, value: SITE_URL },
		{ place: /"host": "(?<value>[^"]*)"/, value: BRAND.domain },
		{ place: /"(?<value>[^"]*)\/api\/app\/update/, value: SITE_URL }
	],
	'programs/app/src/lib.rs': [
		{ place: /const SITE: &str = "(?<value>[^"]*)"; \/\/ brand: site/, value: SITE_URL },
		{ place: /const NAME: &str = "(?<value>[^"]*)"; \/\/ brand: name/, value: BRAND.shortName }
	],
	'programs/app/capabilities/site.json': [
		{ place: /"urls": \["(?<value>[^"]*)"\]/, value: `${SITE_URL}/*` }
	],
	'programs/app/capabilities/site-computer.json': [
		{ place: /"urls": \["(?<value>[^"]*)"\]/, value: `${SITE_URL}/*` }
	],
	'programs/app/Info.ios.plist': [
		{
			place: /<key>WKAppBoundDomains<\/key>\s*<array>\s*<string>(?<value>[^<]*)<\/string>/,
			value: BRAND.domain
		}
	],
	'programs/app/www/index.html': [
		{ place: /<title>(?<value>[^<]*)<\/title>/, value: BRAND.shortName }
	],
	'.github/ISSUE_TEMPLATE/question.yml': [
		{ place: /description: How do I do something in (?<value>[^?]+)\?/, value: BRAND.name }
	]
};

/**
 * `text` with every copy set to the brand's value. Throws when a place is missing, so a copy
 * can't silently fall out of reach.
 */
export function withBrand(path: string, text: string): string {
	let out = text;
	for (const { place, value } of BRAND_COPIES[path] ?? []) {
		const at = new RegExp(place.source, `${place.flags}d`).exec(out)?.indices?.groups?.value;
		if (!at) throw new Error(`${path}: no match for ${place}`);
		out = out.slice(0, at[0]) + value + out.slice(at[1]);
	}
	return out;
}
