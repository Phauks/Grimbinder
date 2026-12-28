/**
 * Every five minutes (`triggers` in wrangler.jsonc): looks at the last quarter of an hour, keeps
 * what is wrong for the Load tab, and emails the admins once when it starts and once when it is
 * over.
 */
import {
	afterCheck,
	isMonthly,
	problemsIn,
	siteTotals,
	type LoadWarning
} from '../src/lib/core/protocol/admin/load-warnings.ts';
import type { LoadFigures } from '../src/lib/core/protocol/admin/load-protocol.ts';
import { SITE_URL } from '../src/lib/core/brand.ts';
import type { EmailEnv } from './account/email.ts';
import { emailAdmins } from './admin-emails.ts';
import type { AdminsEnv } from './admins.ts';
import type { AnalyticsEnv } from './cloudflare-analytics.ts';
import { loadOverEmail, loadWarningEmail } from './load-emails.ts';
import { readLoad } from './load.ts';
import { readLoadCheck, readLoadSettings, saveLoadCheck } from './load-state.ts';
import type { MaintenanceEnv } from './room-maintenance.ts';

/** `cron` in wrangler.jsonc, letter for letter. */
export const LOAD_CRON = '*/5 * * * *';

const MINUTE = 60_000;
/** Cloudflare's figures for the last minutes aren't all in yet. */
const LATE_MS = 3 * MINUTE;
const LOOK_BACK_MS = 15 * MINUTE;

type LoadCheckEnv = AdminsEnv & AnalyticsEnv & EmailEnv & MaintenanceEnv;

async function tell(
	env: LoadCheckEnv,
	{ started, over }: { started: LoadWarning[]; over: LoadWarning[] },
	figures: LoadFigures
): Promise<void> {
	const url = new URL(SITE_URL);
	const totals = siteTotals(figures);
	for (const warning of started)
		await emailAdmins(env, url, (to) => loadWarningEmail(to, warning, totals, figures.month));
	for (const warning of over.filter((each) => !isMonthly(each)))
		await emailAdmins(env, url, (to) => loadOverEmail(to, warning));
}

export async function checkLoad(env: LoadCheckEnv, now: number): Promise<void> {
	// Nowhere to keep what was found: every check would email it again.
	if (!env.SITE) return;
	const to = now - LATE_MS;
	const figures = await readLoad(env, { from: to - LOOK_BACK_MS, to, bar: 5 });
	// Not knowing is no reason to say it is over; the tab says how old the last check is.
	if (!figures) return;
	const [settings, before] = await Promise.all([readLoadSettings(env), readLoadCheck(env)]);
	const after = afterCheck(before.open, problemsIn(figures, settings), now);
	// Kept first: a check that breaks off while emailing doesn't start again from the beginning.
	await saveLoadCheck(env, { open: after.open, checkedAt: now });
	if (settings.on) await tell(env, after, figures);
}
