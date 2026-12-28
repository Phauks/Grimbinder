/**
 * When the words of the Terms and the privacy policy last changed, for the "Last updated" line
 * at the end of each page. A real moment, never a planned one (Trevor, 2026-12-25: "Impossible
 * date", when the page showed the acceptance version, by then in January 2027). A change to a
 * page's words sets its line here to now (`date -u +%Y-%m-%dT%H:%MZ`); `policy-dates.test.ts`
 * fails on a moment that hasn't come yet.
 *
 * Whether people are asked to accept again is `PRIVACY_VERSION` (account-protocol.ts), which no
 * page shows.
 */
export const POLICY_CHANGED = {
	privacy: '2026-12-28T00:30Z',
	terms: '2026-12-27T23:51Z'
} as const;

/**
 * The day it was for the reader, such as "25 December 2026". In the device's own time zone, so
 * someone west of Greenwich never reads tomorrow's date.
 */
export function lastUpdated(page: keyof typeof POLICY_CHANGED, timeZone?: string): string {
	return new Date(POLICY_CHANGED[page]).toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone
	});
}
