/**
 * Puts the installers of the program that carries calls (programs/call-host) where Change call's
 * Download finds them. Runs in the workflow that builds them, on `main` only: the site takes them
 * from nobody else (worker/github-proof.ts).
 *
 * `node scripts/put-call-host.ts <folder>`: the workflow's downloaded artifacts.
 */
import { globSync, readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { BRAND } from '../src/lib/core/brand.ts';
import { programPath, type ProgramSystem } from '../src/lib/core/sync/call-host.ts';

const site = `https://${BRAND.domain}`;
const { ACTIONS_ID_TOKEN_REQUEST_URL: ask, ACTIONS_ID_TOKEN_REQUEST_TOKEN: pass } = process.env;
const folder = process.argv[2];
if (!ask || !pass || !folder) throw new Error('This runs in the "Call host program" workflow.');

const TRIES = 15;

/** One for each installer: a token is good for minutes only. */
async function token(): Promise<string> {
	const answer = await fetch(`${ask}&audience=${encodeURIComponent(site)}`, {
		headers: { Authorization: `Bearer ${pass}` }
	});
	if (!answer.ok) throw new Error(`GitHub gave no token: ${answer.status}`);
	return ((await answer.json()) as { value: string }).value;
}

const FILES: Record<ProgramSystem, string> = {
	windows: '**/*-setup.exe',
	mac: '**/*.dmg',
	linux: '**/*.deb'
};
for (const [system, pattern] of Object.entries(FILES) as [ProgramSystem, string][]) {
	const found = globSync(pattern, { cwd: folder });
	if (found.length !== 1) throw new Error(`${system}: ${found.length} installers, not one`);
	const file = readFileSync(`${folder}/${found[0]}`);
	// The site may still be deploying the same change.
	for (let tries = 1; ; tries++) {
		const answer = await fetch(site + programPath(system), {
			method: 'PUT',
			headers: { Authorization: `Bearer ${await token()}` },
			body: file
		});
		if (answer.ok) break;
		const said = `${system}: ${answer.status} ${await answer.text()}`;
		if (tries === TRIES) throw new Error(said);
		console.log(`${said}, trying again in a minute`);
		await setTimeout(60_000);
	}
	console.log(`${system}: ${(file.length / 1e6).toFixed(1)} MB`);
}
