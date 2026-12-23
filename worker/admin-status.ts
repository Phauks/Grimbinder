import {
	ADMIN_STATUS_API,
	type AdminStatus
} from '../src/lib/features/admin/admin-status-protocol.ts';
import { getUser, sameOriginJson, type Env } from './account/routes.ts';
import { isAdmin } from './admins.ts';
import { noStore, text } from './http.ts';
import { voiceBudget, type VoiceBudgetEnv } from './voice-budget.ts';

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
	if (!auth || !(await isAdmin(env, url, auth.user.email))) return text('Not found', 404);
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return text('This request must come from the app', 403);

	const [{ limits, usedGb }, copies] = await Promise.all([
		voiceBudget(env),
		// A preview may be newer than the shared data Worker it asks, which then has no answer.
		env.DATA?.copyStatus().catch((error: unknown) => {
			console.error('admin status: copies not read', String(error));
			return undefined;
		})
	]);
	const status: AdminStatus = {
		calls: {
			...(usedGb !== undefined && { usedGb }),
			audioOnlyGb: limits.audioOnlyGb,
			stopGb: limits.stopGb
		},
		...(copies && { copies })
	};
	return Response.json(status, { headers: noStore });
}
