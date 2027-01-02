/**
 * Security events, in Cloudflare's logs beside the request lines (kept 7 days, as the Privacy
 * policy says): sign-ins and refused ones, changes to how an account is signed in to, and
 * refused requests. An account is named by its ID; never an email address, a code, a password or
 * a key. docs/security.md lists them.
 */
export type SecurityEvent =
	| 'sign-in'
	| 'sign-in-refused'
	| 'sign-out'
	| 'switched'
	| 'confirmed'
	| 'confirm-refused'
	| 'password-changed'
	| 'email-changed'
	| 'second-step-set-up'
	| 'second-step-passed'
	| 'second-step-refused'
	| 'key-made'
	| 'key-changed'
	| 'key-revoked'
	| 'webhook-made'
	| 'webhook-changed'
	| 'webhook-deleted'
	| 'sessions-ended'
	| 'account-deleted'
	| 'team-changed'
	| 'refused';

export function logSecurity(
	event: SecurityEvent,
	details: Record<string, string | number> = {}
): void {
	console.log({ security: event, ...details });
}

/** Logs an API answer that refused someone: not signed in, not allowed, or too often. */
export function logRefusal(request: Request, path: string, status: number): void {
	if (!path.startsWith('/api/') || ![401, 403, 429].includes(status)) return;
	logSecurity('refused', { status, method: request.method, path });
}
