import { noStore, text } from './http.ts';
import {
	ADMIN_COPIES_API,
	ADMIN_COPIES_LIST,
	ADMIN_COPIES_TAKE,
	copyTime,
	parseAdminCopyPath,
	parseRestoreRequest
} from '../src/lib/core/protocol/account/admin-copies-protocol.ts';
import { getUser, readBody, sameOriginJson, type Env } from './account/routes.ts';
import { backupRestoredEmail } from './account/email.ts';
import { askForCode } from './admin-code.ts';
import { emailAdmins } from './admin-emails.ts';
import { isAdmin } from './admins.ts';
import { reportBox } from './report-box.ts';

/**
 * `/api/admin/copies/*` (admin-copies-protocol.ts): the nightly copies of the shared data
 * Worker's data, and putting back what is missing, which asks for a code (admin-code.ts) and is
 * emailed to every admin. As the admins' other routes, 404 unless an admin account asks, and only
 * from our own pages. Undefined for other paths.
 */
export async function handleAdminCopies(
	request: Request,
	env: Env,
	url: URL
): Promise<Response | undefined> {
	if (!url.pathname.startsWith(`${ADMIN_COPIES_API}/`)) return undefined;
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return text('This request must come from the app', 403);
	const data = env.DATA;
	if (!data) return text('Copies are not available on this site', 503);
	const answer = (body: unknown) => Response.json(body, { headers: noStore });

	if (url.pathname === ADMIN_COPIES_LIST) return answer({ copies: await data.listCopies() });
	const line = { at: Date.now(), admin: auth.userId };
	if (url.pathname === ADMIN_COPIES_TAKE) {
		const copy = await data.takeCopy();
		await reportBox(env).addLog({ ...line, action: 'backup-made' });
		return answer({ copy });
	}

	const target = parseAdminCopyPath(url.pathname);
	if (!target) return text('Not found', 404);
	if (target.action === 'compare') {
		const contents = await data.compareCopy(target.id);
		return contents ? answer(contents) : text('Not found', 404);
	}
	const body = await readBody(request);
	const asked = parseRestoreRequest(body);
	if (!asked) return text('Bad request', 400);
	const first = await askForCode(env, auth, body?.code, Date.now());
	if (first) return first;
	const result = await data.restoreCopy(target.id, asked);
	if (!result) return text('Not found', 404);
	// Who restored what, by id only, for the logs.
	console.log(`Admin ${auth.userId} restored from ${target.id}`, JSON.stringify(result));
	const { accounts, items, reports, games } = result;
	await reportBox(env).addLog({
		...line,
		action: 'backup-restored',
		backup: copyTime(target.id),
		restored: { accounts: accounts.length, items: items.length, reports, games }
	});
	await emailAdmins(env, url, (to) =>
		backupRestoredEmail(to, copyTime(target.id), result, auth.user.username)
	);
	return answer(result);
}
