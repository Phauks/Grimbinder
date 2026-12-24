/** Publishing to the Workshop from a signed-in device, for the server tests. */
import { expect } from 'vitest';
import {
	workshopChecksum,
	type WorkshopPublishResult
} from '../../src/lib/core/workshop/workshop.ts';
import type { ItemLanguages } from '../../src/lib/core/workshop/languages/item-languages.ts';
import type { Device } from './client.ts';

/** Publishes a script holding `file`, as the app does. */
export async function publish(author: Device, extra: Record<string, unknown> = {}) {
	const file = extra.file ?? [{ id: '_meta', name: 'Mine' }, 'imp', 'chef'];
	return author.post('/api/workshop/publish', {
		kind: 'script',
		name: 'My script',
		about: '',
		game: 'botc',
		tags: [],
		ai: [],
		notes: '',
		access: 'everyone',
		needs: [],
		file,
		checksum: await workshopChecksum(file, undefined, extra.languages as ItemLanguages | undefined),
		...extra
	});
}

export async function published(author: Device, extra?: Record<string, unknown>) {
	const answer = await publish(author, extra);
	expect(answer.status).toBe(200);
	const result = (await answer.json()) as WorkshopPublishResult;
	if (!result.ok) throw new Error(`Not published: ${result.reason}`);
	return result;
}
