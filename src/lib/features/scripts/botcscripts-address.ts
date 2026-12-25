/**
 * BotC Scripts' own addresses: reading a pasted number or link, and the page to credit. Apart from
 * the code that talks to the site (`botcscripts-api.ts`), so New game opens without that.
 */
export const BOTC_SCRIPTS_ORIGIN = 'https://botcscripts.com';

/** Which BotC Scripts entry to load: a script (latest or one version) or a version by its pk. */
export type BotcScriptsRef =
	{ kind: 'script'; scriptId: number; version?: string } | { kind: 'version'; versionId: number };

const ID = /^\d{1,9}$/;
/** Version labels on the site look like "1.0.0"; keep them to safe path characters. */
export const BOTC_VERSION = /^[\w.-]{1,32}$/;

/**
 * Reads a BotC Scripts reference from what the Storyteller pasted: a script number, a
 * script page link (`/script/123` or `/script/123/1.0.0`, plus anything after it such as
 * `/download`), or an API link (`/api/scripts/6669/json/`, the site's "JSON" button).
 */
export function parseBotcScriptsRef(input: string): BotcScriptsRef | undefined {
	const text = input.trim();
	if (ID.test(text)) return { kind: 'script', scriptId: Number(text) };
	let url: URL;
	try {
		url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`);
	} catch {
		return undefined;
	}
	if (!/^(www\.)?botcscripts\.com$/i.test(url.hostname)) return undefined;
	const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
	if (parts[0] === 'api' && parts[1] === 'scripts' && ID.test(parts[2] ?? '')) {
		return { kind: 'version', versionId: Number(parts[2]) };
	}
	if (parts[0] === 'script' && ID.test(parts[1] ?? '')) {
		const version = parts[2];
		return version && BOTC_VERSION.test(version)
			? { kind: 'script', scriptId: Number(parts[1]), version }
			: { kind: 'script', scriptId: Number(parts[1]) };
	}
	return undefined;
}

/** The public page for a script, for "from BotC Scripts" links. */
export function scriptPageUrl(scriptId: number, version?: string): string {
	return `${BOTC_SCRIPTS_ORIGIN}/script/${scriptId}${version ? `/${encodeURIComponent(version)}` : ''}`;
}
