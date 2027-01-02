/**
 * An address on another site that our server may ask, given by someone who uses the app: a
 * Workshop connector's list, or a webhook.
 */
import { BRAND } from '#lib/core/brand.ts';

/** Names of this computer or a local network, which no public address ends in. */
const LOCAL_NAME =
	/(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|arpa|onion)$/;
const isOurs = (host: string): boolean =>
	[BRAND.domain, ...BRAND.formerDomains].some((own) => host === own || host.endsWith(`.${own}`));

/**
 * The address cleaned up, when it is one: https, on the usual port, at a public name that isn't
 * ours (`site` is the host we run at, when that is another). A number for a host is refused, as
 * private ones are numbers; Cloudflare refuses a name that leads to one as it is asked.
 */
export function publicAddress(raw: unknown, max: number, site?: string): string | undefined {
	if (typeof raw !== 'string' || raw.length > max) return undefined;
	let url: URL;
	try {
		url = new URL(raw.trim());
	} catch {
		return undefined;
	}
	if (url.protocol !== 'https:' || url.port || url.username || url.password) return undefined;
	const host = url.hostname.toLowerCase().replace(/\.$/, '');
	// A name's last part has a letter in it, and a number's never does.
	if (!/^(?:[a-z0-9_-]+\.)+(?=[a-z0-9-]*[a-z])[a-z0-9-]+$/.test(host)) return undefined;
	if (LOCAL_NAME.test(host) || isOurs(host) || host === site?.toLowerCase()) return undefined;
	url.hash = '';
	return url.href.length <= max ? url.href : undefined;
}
