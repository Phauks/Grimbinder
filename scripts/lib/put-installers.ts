/**
 * Sends a workflow's installers to the site, which takes them from nobody but that workflow on
 * `main` (worker/github-proof.ts).
 */
import { createHash } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { BRAND } from '../../src/lib/core/brand.ts';

const site = `https://${BRAND.domain}`;
const { ACTIONS_ID_TOKEN_REQUEST_URL: ask, ACTIONS_ID_TOKEN_REQUEST_TOKEN: pass } = process.env;
const TRIES = 15;

/** One for each installer: a token is good for minutes only. */
async function token(): Promise<string> {
	const answer = await fetch(`${ask}&audience=${encodeURIComponent(site)}`, {
		headers: { Authorization: `Bearer ${pass}` }
	});
	if (!answer.ok) throw new Error(`GitHub gave no token: ${answer.status}`);
	return ((await answer.json()) as { value: string }).value;
}

/** Each path on the site gets the one file in `folder` that fits its pattern. */
export async function putInstallers(
	folder: string | undefined,
	files: Record<string, string>,
	headers: Record<string, string> = {}
): Promise<void> {
	if (!ask || !pass || !folder) throw new Error('This runs in the workflow that builds the files.');
	const found = Object.entries(files).map(([path, pattern]) => {
		const names = globSync(pattern, { cwd: folder });
		if (names.length !== 1) throw new Error(`${path}: ${names.length} files, not one`);
		return { path, file: readFileSync(`${folder}/${names[0]}`) };
	});
	for (const { path, file } of found) {
		// The site may still be deploying the same change.
		for (let tries = 1; ; tries++) {
			const answer = await fetch(site + path, {
				method: 'PUT',
				headers: { ...headers, Authorization: `Bearer ${await token()}` },
				body: file
			});
			if (answer.ok) break;
			const said = `${path}: ${answer.status} ${await answer.text()}`;
			if (tries === TRIES) throw new Error(said);
			console.log(`${said}, trying again in a minute`);
			await setTimeout(60_000);
		}
		// Public in the workflow's log too, to compare with what the site says.
		const hash = createHash('sha256').update(file).digest('hex');
		console.log(`${path}: ${(file.length / 1e6).toFixed(1)} MB, SHA-256 ${hash}`);
	}
}
