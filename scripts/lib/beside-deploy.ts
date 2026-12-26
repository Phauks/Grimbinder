/** What deploying the Workers beside the app rests on (scripts/deploy-beside.ts). */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The config of each. `needed`: the app asks it things, so the app waits until it is live. */
export const BESIDE = [
	// Before the data Worker, whose binding names it.
	{ config: 'wrangler.pictures.jsonc', needed: true },
	{ config: 'wrangler.data.jsonc', needed: true },
	{ config: 'wrangler.closed.jsonc', needed: false },
	{ config: 'wrangler.status.jsonc', needed: false }
] as const;

/**
 * A mark of everything a deploy would send: the bundled code and the config. Wrangler's
 * README.md and the source map name the time and the folder, so they differ every time.
 */
export function bundleMark(folder: string, config: string): string {
	const hash = createHash('sha256').update(config);
	const files = readdirSync(folder, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile() && entry.name !== 'README.md' && !entry.name.endsWith('.map'))
		.map((entry) => join(entry.parentPath, entry.name))
		.sort();
	if (!files.length) throw new Error(`Nothing was bundled into ${folder}`);
	for (const file of files) hash.update(file.slice(folder.length)).update(readFileSync(file));
	return hash.digest('hex').slice(0, 20);
}

/**
 * The environment for Wrangler to deploy another Worker from the app's own Workers Build.
 * Cloudflare sets WRANGLER_CI_OVERRIDE_NAME to the Worker the build belongs to and Wrangler
 * obeys it over the config's name, which would put the other Worker's code on the app's.
 */
export function besideEnvironment(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
	return Object.fromEntries(
		Object.entries(env).filter(([name]) => !name.startsWith('WRANGLER_CI_'))
	);
}

/** The version all requests go to, from `wrangler deployments status --json`; none mid-rollout. */
export function liveVersion(status: string): string | undefined {
	const { versions } = JSON.parse(status) as {
		versions?: { version_id: string; percentage: number }[];
	};
	return versions?.length === 1 ? versions[0].version_id : undefined;
}

/** The mark a version was deployed with, from `wrangler versions view --json`. */
export function versionMark(version: string): string | undefined {
	return (JSON.parse(version) as { annotations?: Record<string, string> }).annotations?.[
		'workers/tag'
	];
}
