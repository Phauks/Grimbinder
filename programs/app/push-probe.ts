/**
 * For the workflow: sends a real notification to the app on GitHub's Android emulator, the way
 * the site's Worker does.
 *   node push-probe.ts keys <keys.json>               makes signing keys, and prints the public one
 *   node push-probe.ts send <keys.json> <probe.json>  pushes to the address the app was given
 */
import { readFileSync, writeFileSync } from 'node:fs';
import {
	makePushKeys,
	parsePushAddress,
	publicPushKey,
	pushRequest
} from '../../src/lib/core/sync/web-push.ts';

const [what, keysFile, probeFile] = process.argv.slice(2);

if (what === 'keys') {
	const keys = await makePushKeys();
	writeFileSync(keysFile, JSON.stringify(keys));
	console.log(await publicPushKey(keys));
} else {
	const keys = JSON.parse(readFileSync(keysFile, 'utf8'));
	const said = JSON.parse(readFileSync(probeFile, 'utf8')).news;
	const to = parsePushAddress(said?.address);
	if (!to) throw new Error(`The app was given no address: ${JSON.stringify(said)}`);
	const news = {
		title: 'Fog night',
		body: 'Starts {when}',
		at: Date.now(),
		tag: 'try',
		open: '/faq'
	};
	// Google has answered 410 to an address it gave out seconds before (2026-12-26), so a new one
	// gets a minute to work.
	for (let left = 6; left; left--) {
		const { url, init } = await pushRequest(to, JSON.stringify(news), keys, Date.now(), 60);
		const response = await fetch(url, init);
		console.log('push', response.status, await response.text());
		process.exitCode = response.ok ? 0 : 1;
		if (response.status !== 410) break;
		if (left > 1) await new Promise((done) => setTimeout(done, 12_000));
	}
}
