/**
 * The app's brand: its name, tagline, web addresses, repository and icons, in one place
 * (Trevor, 2026-12-17: "our name will be changing in the near future, make sure the framework
 * is ready so that swapping is easy"). Everything people see reads from here.
 *
 * Renaming the app: change this file, run `npm run brand:sync` (it copies these values into the
 * files that can't import this one: the web app manifest, the start-up failure screen, the
 * Worker's sign-in sender and the Room bots workflow), then follow `docs/RENAME.md` for what
 * lives outside the repository. `scripts/brand-files.test.ts` fails until the copies match.
 *
 * Not here, on purpose: storage keys (`grim-games:*`), the Worker and Durable Object names and
 * other ids nobody sees. They keep working under any name, so a rename leaves them alone.
 */
export const BRAND = {
	/** The app's name wherever people see it (Trevor, 2026-12-19: matches the domain). */
	name: 'The Midnight Saloon',
	/**
	 * The name the drawn logo says (`core/logo/logo-art.ts`). Leave it alone in a rename until
	 * the logo is drawn again: while it differs from `name`, the app writes its name out as text.
	 */
	logoSays: 'The Midnight Saloon',
	/** The installed app's name under its Home Screen icon, where space is short. */
	shortName: 'Midnight Saloon',
	/** What the app is, beside the logo on About and on a shared link's card (Trevor, 2027-01-01: every kind of game). */
	tagline: 'Play games with your friends, around a table or far apart.',
	/** What an install prompt or app store listing says the app is (the web app manifest). */
	description: 'A touch-first app for hosting and playing games with your friends.',
	/** Who makes the app, as About and Credits name them (Trevor, 2026-12-31). */
	maker: 'Wildheart',
	/** Production's host. */
	domain: 'themidnightsaloon.com',
	/**
	 * Hosts the app used to live on. A Cloudflare Redirect Rule on each sends every address to
	 * `domain`, except `/service-worker.js`: there the Worker serves one that retires the copy of
	 * the app a device kept, so it opens the new address too (`worker/former-domain.ts`).
	 */
	formerDomains: ['grimbinder.com', 'beta.grimbinder.com'],
	/** The address sign-in emails come from (Cloudflare Email Service, onboarded per domain). */
	signInEmail: 'sign-in@themidnightsaloon.com',
	/** The address people write to (Cloudflare Email Routing forwards it to the inbox of who runs the app). */
	supportEmail: 'support@themidnightsaloon.com',
	/** The start of every file the app names for a download, such as an account export. */
	fileSlug: 'midnight-saloon',
	/** The public GitHub repository, as owner/name: build links, the changelog and reports. */
	githubRepo: 'Phauks/the-midnight-saloon',
	/**
	 * The app icon in each size, under `static/`, drawn from the logo's moons by `npm run
	 * brand:pictures`. A new icon takes new file names: installed apps and chat apps keep the
	 * picture they have for an address they know. Then `npm run brand:sync`.
	 */
	icons: {
		small: '/icons/moons-192.png',
		large: '/icons/moons-512.png',
		maskable: '/icons/moons-maskable-512.png',
		appleTouch: '/icons/moons-apple-touch.png'
	}
} as const;

/** The app's name, as `BRAND.name`: the one most text needs. */
export const APP_NAME: string = BRAND.name;

/** Production's address, such as `https://themidnightsaloon.com`. */
export const SITE_URL = `https://${BRAND.domain}`;

/** The public status page (worker/status/), on an address of its own so it answers when the site doesn't. */
export const STATUS_URL = `https://status.${BRAND.domain}`;

/** The repository on GitHub, for links to commits, pull requests and new issues. */
export const REPOSITORY_URL = `https://github.com/${BRAND.githubRepo}`;
