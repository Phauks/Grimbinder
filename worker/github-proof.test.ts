import { beforeAll, expect, it, vi } from 'vitest';
import { fromWorkflow } from './github-proof.ts';

const RSA = {
	name: 'RSASSA-PKCS1-v1_5',
	hash: 'SHA-256',
	modulusLength: 2048,
	publicExponent: new Uint8Array([1, 0, 1])
};
const SITE = 'https://site.example';
let github: CryptoKeyPair;
let other: CryptoKeyPair;
let fetcher: typeof fetch;

beforeAll(async () => {
	const pair = () => crypto.subtle.generateKey(RSA, true, ['sign', 'verify']);
	[github, other] = (await Promise.all([pair(), pair()])) as CryptoKeyPair[];
	const key = (await crypto.subtle.exportKey('jwk', github.publicKey)) as JsonWebKey;
	fetcher = vi.fn(async () => Response.json({ keys: [{ ...key, kid: 'k1' }] }));
});

const encode = (data: Uint8Array | string) =>
	btoa(typeof data === 'string' ? data : String.fromCharCode(...data))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replaceAll('=', '');

const now = () => Math.floor(Date.now() / 1000);
const claims = () => ({
	iss: 'https://token.actions.githubusercontent.com',
	aud: SITE,
	exp: now() + 300,
	nbf: now() - 300,
	repository_id: '1421023866',
	ref: 'refs/heads/main',
	workflow_ref: 'owner/repo/.github/workflows/call-host.yml@refs/heads/main'
});

async function proves(change: object = {}, by = github, head: object = {}): Promise<boolean> {
	const said = [
		{ alg: 'RS256', kid: 'k1', ...head },
		{ ...claims(), ...change }
	]
		.map((part) => encode(JSON.stringify(part)))
		.join('.');
	const signed = await crypto.subtle.sign(RSA.name, by.privateKey, new TextEncoder().encode(said));
	const Authorization = `Bearer ${said}.${encode(new Uint8Array(signed))}`;
	const request = new Request(SITE, { headers: { Authorization } });
	return fromWorkflow(request, 'call-host.yml', SITE, fetcher);
}

it('takes the token of the workflow on main', async () => {
	expect(await proves()).toBe(true);
});

it.each([
	['another repository', { repository_id: '1' }],
	['a branch', { ref: 'refs/heads/other' }],
	['a pull request', { ref: 'refs/pull/7/merge' }],
	['another workflow', { workflow_ref: 'owner/repo/.github/workflows/ci.yml@refs/heads/main' }],
	[
		'the workflow as a branch has it',
		{ workflow_ref: 'owner/repo/.github/workflows/call-host.yml@refs/heads/other' }
	],
	['another site', { aud: 'https://elsewhere.example' }],
	['another issuer', { iss: 'https://elsewhere.example' }],
	['a run long over', { exp: now() - 1 }],
	['no end', { exp: undefined }]
])('refuses one for %s', async (_, change) => {
	expect(await proves(change)).toBe(false);
});

it('refuses one GitHub did not sign, by a key it does not have, or none at all', async () => {
	expect(await proves({}, other)).toBe(false);
	expect(await proves({}, github, { kid: 'k2' })).toBe(false);
	expect(await proves({}, github, { alg: 'none' })).toBe(false);
	expect(await fromWorkflow(new Request(SITE), 'call-host.yml', SITE, fetcher)).toBe(false);
});
