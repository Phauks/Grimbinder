/**
 * The ids of the party games the app runs, apart from their rules (`registry.ts`), so a screen
 * that only asks whether an id is taken doesn't download every game's rules and word lists.
 * `kinds.test.ts` keeps it the same as the registry.
 */
export const PARTY_KINDS: readonly string[] = [
	'two-rooms',
	'crooked-council',
	'dry-county',
	'one-night',
	'cheese-thief',
	'fake-artist',
	'heads-up',
	'imposter',
	'insider',
	'fools-gold',
	'spyfall',
	'crossed-wires',
	'werewords'
];
