import { describe, expect, it } from 'vitest';
import {
	decodeScriptToolPayload,
	scriptToolPayload,
	ScriptToolLinkError
} from './script-tool-link.ts';

// [{"id":"_meta","name":"Tiny Town","author":"Tester"},"chef","imp"], gzipped and base64-encoded.
const PAYLOAD =
	'H4sIAAAAAAAAA4uuVspMUbJSis9NLUlU0lHKS8xNVbJSCsnMq1QIyS/PU9JRSiwtycgvAgmmFpekFinV6iglZ6SmKekoZeYWKMUCAOsM8rlCAAAA';
const ONCE = encodeURIComponent(PAYLOAD);
const TWICE = encodeURIComponent(ONCE);
const TOOL = 'https://script.bloodontheclocktower.com/?script=';

describe('scriptToolPayload', () => {
	it.each([
		['encoded once', TOOL + ONCE],
		['encoded twice, as on the official Scripts page', TOOL + TWICE],
		['with surrounding spaces', `  ${TOOL + ONCE}  `]
	])('reads a link %s', (_, link) => {
		expect(scriptToolPayload(link)).toBe(PAYLOAD);
	});

	it.each([
		'https://example.com/?script=' + ONCE,
		TOOL,
		'https://script.bloodontheclocktower.com/',
		'not a link',
		TOOL + '%3Cscript%3E'
	])('ignores %s', (text) => {
		expect(scriptToolPayload(text)).toBeUndefined();
	});
});

describe('decodeScriptToolPayload', () => {
	it('unzips the script JSON', async () => {
		const text = await decodeScriptToolPayload(PAYLOAD);
		expect(JSON.parse(text)).toEqual([
			{ id: '_meta', name: 'Tiny Town', author: 'Tester' },
			'chef',
			'imp'
		]);
	});

	it('explains a damaged link', async () => {
		await expect(decodeScriptToolPayload('AAAA')).rejects.toBeInstanceOf(ScriptToolLinkError);
	});
});
