/** Responses the Worker's own routes share. */

/** Answers that depend on who asks, or change at once, are never cached. */
export const noStore = { 'Cache-Control': 'no-store' };

/** A plain-text answer, usually an error, that is never cached. */
export function text(message: string, status: number): Response {
	return new Response(message, { status, headers: noStore });
}

/** Who asks, for the limits per address (rate-limits.ts). */
export const clientAddress = (request: Request): string =>
	request.headers.get('CF-Connecting-IP') ?? 'local';
