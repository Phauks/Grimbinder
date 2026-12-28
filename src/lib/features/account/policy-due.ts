/**
 * Where the changed Terms and privacy policy aren't asked about (PolicyChanged.svelte): the pages
 * that say what they are, and Account, where someone who won't accept them can still download
 * their data and delete the account. A vote on screen is a room's, though its page keeps the menu.
 */
const NEVER_ASKS = [
	'/terms',
	'/privacy',
	'/age-requirements',
	'/security-and-rules',
	'/account',
	'/room-vote'
];

export const asksAboutPolicy = (routeId: string | null): boolean =>
	routeId !== null && !NEVER_ASKS.includes(routeId);
