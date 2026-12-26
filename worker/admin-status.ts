import {
	ADMIN_STATUS_API,
	type AdminStatus
} from '../src/lib/core/protocol/admin/admin-status-protocol.ts';
import { getUser, sameOriginJson, type Env } from './account/routes.ts';
import { isAdmin } from './admins.ts';
import { forum } from './forum/api.ts';
import { reportBox } from './report-box.ts';
import { noStore, text } from './http.ts';
import { voiceBudget, type VoiceBudgetEnv } from './voice-budget.ts';

/** The call data used this month and the nightly copies. */
export async function serverStatus(
	env: Env & VoiceBudgetEnv
): Promise<Omit<AdminStatus, 'safetyReports' | 'hiddenPosts'>> {
	const [{ limits, usedGb }, copies] = await Promise.all([
		voiceBudget(env),
		// A preview may be newer than the shared data Worker it asks, which then has no answer.
		env.DATA?.copyStatus().catch((error: unknown) => {
			console.error('admin status: copies not read', String(error));
			return undefined;
		})
	]);
	return {
		calls: {
			...(usedGb !== undefined && { usedGb }),
			audioOnlyGb: limits.audioOnlyGb,
			stopGb: limits.stopGb
		},
		...(copies && { copies })
	};
}

/**
 * `POST /api/admin/status` (admin-status-protocol.ts): what waits for an admin. 404 unless an
 * admin account asks, and only from our own pages. Undefined for other paths.
 */
export async function handleAdminStatus(
	request: Request,
	env: Env & VoiceBudgetEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== ADMIN_STATUS_API) return undefined;
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return text('This request must come from the app', 403);

	const [server, safety, hiddenPosts] = await Promise.all([
		serverStatus(env),
		reportBox(env)
			.openPrivate()
			.catch((error: unknown) => {
				console.error('admin status: reports not counted', String(error));
				return 0;
			}),
		forum(env)
			?.waiting()
			.catch((error: unknown) => {
				console.error('admin status: hidden posts not counted', String(error));
				return 0;
			})
	]);
	return Response.json(
		{ safetyReports: safety, hiddenPosts: hiddenPosts ?? 0, ...server } satisfies AdminStatus,
		{ headers: noStore }
	);
}
