/** Asks the site, from outside as anyone would, whether each part of it works. */
import { SITE_URL } from '../../src/lib/core/brand.ts';
import { MAINTENANCE_HEADER, readMaintenance } from '../../src/lib/core/maintenance/maintenance.ts';
import { HEALTH_API, healthPath } from '../../src/lib/core/status/health.ts';
import {
	STATUS_PARTS,
	type StatusCheck,
	type StatusPart
} from '../../src/lib/core/status/status.ts';

/** An answer slower than this is as good as none. */
const PATIENCE_MS = 10_000;
/** One lost request says little, so whatever fails is asked again after this long. */
const AGAIN_AFTER_MS = 5_000;

type Ask = (url: string) => Promise<Response>;
const ask: Ask = (url) =>
	fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(PATIENCE_MS) });

async function works(part: StatusPart, asks: Ask): Promise<boolean> {
	try {
		const answer = await asks(part === 'site' ? `${SITE_URL}/` : SITE_URL + healthPath(part));
		await answer.body?.cancel();
		const right = part !== 'site' || !!answer.headers.get('Content-Type')?.includes('text/html');
		if (answer.ok && right) return true;
		console.warn(`${part}: answered ${answer.status}`);
	} catch (error) {
		console.warn(`${part}: no answer`, String(error));
	}
	return false;
}

/**
 * Whether the site is closed on purpose, which its own server says. While that has no answer to
 * give, nobody can: the backup page (worker/closed/) is for a server that broke, not for planned work.
 */
async function closedOnPurpose(asks: Ask): Promise<StatusCheck['maintenance']> {
	try {
		const answer = await asks(SITE_URL + HEALTH_API);
		await answer.body?.cancel();
		if (!answer.ok) return null;
		const told = readMaintenance(answer.headers.get(MAINTENANCE_HEADER));
		return told?.startsIn === 0 ? { message: told.message } : undefined;
	} catch {
		return null;
	}
}

export async function checkSite(
	at: number,
	{ asks = ask, againAfter = AGAIN_AFTER_MS } = {}
): Promise<StatusCheck> {
	const [maintenance, ...answers] = await Promise.all([
		closedOnPurpose(asks),
		...STATUS_PARTS.map(async (part) => {
			if (await works(part, asks)) return true;
			await new Promise((wake) => setTimeout(wake, againAfter));
			return works(part, asks);
		})
	]);
	return { at, maintenance, failed: STATUS_PARTS.filter((_, index) => !answers[index]) };
}
