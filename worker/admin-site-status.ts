import {
	parseProblemChange,
	SITE_STATUS_API,
	type SiteProblems
} from '../src/lib/core/protocol/admin/site-status-protocol.ts';
import type { Problem, ProblemChange } from '../src/lib/core/status/status.ts';
import { getUser, readBody, sameOriginJson, type Env } from './account/routes.ts';
import { isAdmin } from './admins.ts';
import { noStore, text } from './http.ts';
import { reportBox } from './report-box.ts';

export interface SiteStatusEnv {
	/** The status page's own Worker (worker/status/). */
	STATUS?: {
		problems(): Promise<Problem[]>;
		change(change: ProblemChange): Promise<boolean>;
	};
}

/**
 * `/api/admin/site-status` (site-status-protocol.ts): what admins write on the public status page.
 * As the admins' other routes, 404 unless an admin account asks, and only from our own pages.
 * Undefined for other paths.
 */
export async function handleAdminSiteStatus(
	request: Request,
	env: Env & SiteStatusEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== SITE_STATUS_API) return undefined;
	const auth = await getUser(request, env);
	if (!auth || !(await isAdmin(env, url, auth))) return text('Not found', 404);
	if (request.method !== 'POST') return text('Method not allowed', 405);
	if (!sameOriginJson(request, url)) return text('This request must come from the app', 403);
	if (!env.STATUS) return text("The status page isn't connected to this site.", 503);

	const change = parseProblemChange(await readBody(request));
	if (change === undefined) return text('Bad request', 400);
	if (change) {
		if (!(await env.STATUS.change(change))) return text('Not found', 404);
		await reportBox(env).addLog({
			at: Date.now(),
			admin: auth.userId,
			action: 'status-page',
			...((change.note || change.title) && { reason: change.note ?? change.title })
		});
	}
	const answer: SiteProblems = { problems: await env.STATUS.problems() };
	return Response.json(answer, { headers: noStore });
}
