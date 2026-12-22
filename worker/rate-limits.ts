/** The limits per caller (wrangler.jsonc), and the switch that lifts them for the e2e server. */
export interface LimitsEnv {
	/**
	 * "off" only in the local e2e server (playwright.config.ts), where every test shares one
	 * address and a full run would trip the limits. Never set on Cloudflare.
	 */
	SHARE_LIMITS?: string;
}

/** Whether the caller, an address or an account, is still under a limit. Counts this call. */
export async function allowed(
	env: LimitsEnv,
	limiter: RateLimit,
	caller: string
): Promise<boolean> {
	if (env.SHARE_LIMITS === 'off') return true;
	return (await limiter.limit({ key: caller })).success;
}
