/**
 * Who is an admin: a sign-in email in the ADMIN_EMAILS secret (report-box.ts), and nothing else
 * (Trevor, 2026-10-22: no admin list in the app). An admin's API key reaches a short list of its
 * own (admin-keys.ts, Trevor, 2026-12-24) and is never an admin here. Kept apart
 * from reports.ts so the account routes can ask too (Trevor, 2026-10-18: Account settings
 * shows the plan, and Admin) without importing it.
 */
import { emailSender, type EmailEnv } from './account/email.ts';
import type { Authenticated } from './account/objects/user.ts';
import type { SecondStep } from '../src/lib/core/protocol/account/account-protocol.ts';
import { listedAdmin, reportBox, type ReportBoxEnv } from './report-box.ts';

export interface AdminsEnv extends EmailEnv, ReportBoxEnv {
	/**
	 * "on" only in the local e2e server: trusts sign-ins whose code is shown on screen. Admin
	 * accounts otherwise count only where sign-in codes really go by email, since a local run
	 * shows the code to whoever asks for it (account/email.ts).
	 */
	ADMINS_TRUST_PREVIEW_SIGN_IN?: string;
}

/** Whether a signed-in account can be trusted to be who it says, for admin rights here. */
export function adminSignInTrusted(env: AdminsEnv, url: URL): boolean {
	return emailSender(env, url).delivery === 'email' || env.ADMINS_TRUST_PREVIEW_SIGN_IN === 'on';
}

/**
 * Whether the account with this email is an admin's on this site (false where sign-in can't be
 * trusted), whoever is asking: `isAdmin` says what a session may do. ADMIN_EMAILS is read where the reports are kept; this Worker's own copy only
 * matters without the shared data Worker (the local e2e server sets it).
 */
export async function isAdminAccount(env: AdminsEnv, url: URL, email: string): Promise<boolean> {
	if (!adminSignInTrusted(env, url)) return false;
	if (listedAdmin(env.ADMIN_EMAILS, email)) return true;
	return reportBox(env).isAdmin(email);
}

/**
 * Whether this session has admin rights: an admin's account that passed its second step
 * (account/objects/second-step.ts; Trevor, 2026-12-22). Every admin route asks this one
 * function, which no API key passes. The local server lets an admin in who hasn't set the step up.
 */
export async function isAdmin(env: AdminsEnv, url: URL, auth: Authenticated): Promise<boolean> {
	const passed =
		auth.secondStep === 'passed' ||
		(auth.secondStep === 'none' && env.ADMINS_TRUST_PREVIEW_SIGN_IN === 'on');
	return passed && isAdminAccount(env, url, auth.user.email);
}

/** What an admin's session has yet to do for its rights; undefined for other accounts. */
export async function secondStepFor(
	env: AdminsEnv,
	url: URL,
	auth: Authenticated
): Promise<SecondStep | undefined> {
	if (!(await isAdminAccount(env, url, auth.user.email))) return undefined;
	return ({ none: 'set-up', asked: 'enter', passed: 'done' } as const)[auth.secondStep];
}
