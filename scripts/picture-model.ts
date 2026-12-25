/**
 * Writes the picture checker's model to `worker/picture-check/model/`: NSFWJS's MobileNetV2Mid
 * (MIT, Infinite Red; github.com/infinitered/nsfwjs), out of the scripts its package wraps it in,
 * so the Worker loads plain bytes.
 *
 * Usage: npm run pictures:model
 */
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { runInNewContext } from 'node:vm';

const FROM = 'https://unpkg.com/nsfwjs@4.4.0/dist/models/mobilenet_v2_mid';
const PARTS = ['group1-shard1of2.min.js', 'group1-shard2of2.min.js'];
const SHA256 = {
	'model.json': '935a537cc627402ee7303f75e59083809ab857ae99969523ba1aa726c65c8161',
	'model.bin': 'fee38f0bcbad1a223b8301c014bbf78984365aef5ab08fc3289ed4229ab67f0e'
};

/** What one of the package's scripts holds: the model's description, or part of its numbers. */
async function unwrapped(name: string): Promise<unknown> {
	const response = await fetch(`${FROM}/${name}`);
	if (!response.ok) throw new Error(`${name}: ${response.status}`);
	const module = { exports: {} as { default?: unknown } };
	runInNewContext(await response.text(), { module, exports: module.exports });
	return module.exports.default ?? module.exports;
}

const folder = path.join(import.meta.dirname, '..', 'worker', 'picture-check', 'model');
function write(name: keyof typeof SHA256, bytes: Buffer): void {
	const got = createHash('sha256').update(bytes).digest('hex');
	if (got !== SHA256[name]) throw new Error(`${name}: its contents changed (${got})`);
	writeFileSync(path.join(folder, name), bytes);
	console.log(`${name}: ${bytes.length} bytes`);
}

write('model.json', Buffer.from(JSON.stringify(await unwrapped('model.min.js'))));
const parts = (await Promise.all(PARTS.map(unwrapped))) as string[];
write('model.bin', Buffer.concat(parts.map((part) => Buffer.from(part, 'base64'))));
