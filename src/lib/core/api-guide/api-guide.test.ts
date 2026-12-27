import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	GRANTABLE_SCOPES,
	LIBRARY_PARTS,
	NAMED_DOCS,
	type KeyScope
} from '#lib/core/protocol/account/account-keys.ts';
import { readPublish, workshopChecksum } from '#lib/core/workshop/workshop.ts';
import type { WorkshopPublishRequest } from '#lib/core/workshop/workshop.ts';
import { ALL_API_CALLS, API_CALLS, apiCall } from './index.ts';
import { PROFILE_IDS } from './profile.ts';
import { checksum } from './publish-checksum.js';

const calls = ALL_API_CALLS.flatMap((group) => group.calls);

describe('the API guide', () => {
	it('gives every call a page of its own', () => {
		expect(new Set(calls.map(({ id }) => id)).size).toBe(calls.length);
		for (const call of calls) expect(apiCall(call.id, true)).toBe(call);
	});

	it('shows the calls of an admin key to admins alone', () => {
		const forAdmins = calls.filter(({ needs }) => needs.startsWith('admin'));
		expect(forAdmins).toHaveLength(7);
		const everyone = API_CALLS.flatMap((group) => group.calls);
		expect(everyone).toEqual(calls.filter((call) => !forAdmins.includes(call)));
		for (const { id } of forAdmins) expect(apiCall(id)).toBeUndefined();
	});

	it('has a call for every permission a key can be given', () => {
		const used = calls.flatMap(({ needs, also = [] }) => [needs, ...also.map((a) => a.scope)]);
		const scopes = used.filter((need): need is KeyScope => need.includes(':'));
		// A whole category is its parts together. A call that needs one (the Library's kinds) uses
		// each part of it.
		const unused = GRANTABLE_SCOPES.filter((scope) => {
			const area = scope.split(/[.:]/)[0];
			const whole = `${area}:${scope.split(':')[1]}` as KeyScope;
			if (scope === whole) return false;
			return !scopes.includes(scope) && !scopes.includes(whole);
		});
		expect(unused, 'a permission that does nothing').toEqual([]);
	});

	it('names every kind of the Library a key reaches', () => {
		const kinds = apiCall('read-library')?.fields[0].fields.map(({ name }) => name);
		expect(kinds?.toSorted()).toEqual(Object.keys(LIBRARY_PARTS).toSorted());
	});

	it('names every part of the Profile a key reaches', () => {
		const ids = PROFILE_IDS.fields.map(({ name }) => name);
		expect(ids.toSorted()).toEqual(Object.keys(NAMED_DOCS.profile ?? {}).toSorted());
	});

	it('changes nothing in its version by accident', () => {
		const file = new URL('v1.txt', import.meta.url);
		const promised = readFileSync(file, 'utf8').trim().split('\n');
		const now = calls.flatMap(({ method, path, orAt, needs, fields }) => [
			`${method} ${path} needs ${needs}`,
			...(orAt ? [`${method} ${orAt} needs ${needs}`] : []),
			...fields.flatMap((part) =>
				part.fields.map(
					({ name, type, required }) =>
						`${method} ${path} · ${part.title} · ${name}: ${type}${required ? ', required' : ''}`
				)
			)
		]);
		const lines = [...new Set(now)];
		expect(
			promised.filter((line) => !lines.includes(line)),
			'changed or removed: that breaks scripts. If you mean to, update v1.txt (version.ts)'
		).toEqual([]);
		expect(
			lines.filter((line) => !promised.includes(line)),
			'new: add these lines to v1.txt'
		).toEqual([]);
	});

	it.each(['publish', 'publish-version'])('%s: its example can be published', async (id) => {
		const body = apiCall(id)?.example.body as WorkshopPublishRequest;
		expect(readPublish(body)).toEqual(body);
		expect(await workshopChecksum(body.file)).toBe(body.checksum);
	});

	it('works out the same checksum as the app', async () => {
		const file = { b: [1, { z: 'é "x"', a: null, gone: undefined }], a: 0.5 };
		const tests = { tests: [{ name: 'one' }] };
		const languages = { original: 'en', words: { de: { name: { text: 'Eins' } } } } as never;
		expect(await checksum(file)).toBe(await workshopChecksum(file));
		expect(await checksum(file, tests, languages)).toBe(
			await workshopChecksum(file, tests, languages)
		);
	});
});
