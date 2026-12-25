/**
 * Proof that a request comes from a workflow of this repository running on `main`: the token
 * GitHub gives such a run, signed by GitHub and good for a few minutes, so there is no secret to
 * keep (docs.github.com/en/actions/reference/security/oidc). Whoever can change `main` can deploy
 * this Worker too, so it lets in nobody new.
 */
const ISSUER = 'https://token.actions.githubusercontent.com';
/** This repository's id, which stays through a rename. */
const REPOSITORY_ID = '1421023866';
const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };

interface Claims {
	iss?: unknown;
	aud?: unknown;
	exp?: unknown;
	nbf?: unknown;
	repository_id?: unknown;
	ref?: unknown;
	workflow_ref?: unknown;
}

const bytes = (part: string): Uint8Array<ArrayBuffer> =>
	Uint8Array.from(atob(part.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
const read = <T>(part: string): T => JSON.parse(new TextDecoder().decode(bytes(part))) as T;

/** GitHub's public key `kid`, kept by Cloudflare for an hour. */
async function publicKey(kid: string, fetcher: typeof fetch): Promise<JsonWebKey | undefined> {
	const init = { cf: { cacheTtl: 3600, cacheEverything: true } };
	const answer = await fetcher(`${ISSUER}/.well-known/jwks`, init);
	if (!answer.ok) throw new Error(`GitHub's keys: ${answer.status}`);
	const { keys } = (await answer.json()) as { keys: (JsonWebKey & { kid?: string })[] };
	return keys.find((key) => key.kid === kid);
}

/**
 * Whether `request` carries the token of a run of `workflow` (its file's name) on `main`, made for
 * `audience`.
 */
export async function fromWorkflow(
	request: Request,
	workflow: string,
	audience: string,
	fetcher: typeof fetch = (input, init) => fetch(input, init)
): Promise<boolean> {
	const token = /^Bearer ([\w-]+)\.([\w-]+)\.([\w-]+)$/.exec(
		request.headers.get('Authorization') ?? ''
	);
	if (!token) return false;
	const [, head, body, signature] = token;
	try {
		const { alg, kid } = read<{ alg?: unknown; kid?: unknown }>(head);
		const claims = read<Claims>(body);
		const now = Date.now() / 1000;
		const ours =
			alg === 'RS256' &&
			typeof kid === 'string' &&
			claims.iss === ISSUER &&
			claims.aud === audience &&
			typeof claims.exp === 'number' &&
			claims.exp > now &&
			(typeof claims.nbf !== 'number' || claims.nbf <= now + 60) &&
			claims.repository_id === REPOSITORY_ID &&
			claims.ref === 'refs/heads/main' &&
			typeof claims.workflow_ref === 'string' &&
			claims.workflow_ref.endsWith(`/.github/workflows/${workflow}@refs/heads/main`);
		if (!ours) return false;
		const jwk = await publicKey(kid, fetcher);
		if (!jwk) return false;
		const key = await crypto.subtle.importKey('jwk', jwk, RS256, false, ['verify']);
		const signed = new TextEncoder().encode(`${head}.${body}`);
		return await crypto.subtle.verify(RS256.name, key, bytes(signature), signed);
	} catch (error) {
		console.error('github proof', String(error));
		return false;
	}
}
