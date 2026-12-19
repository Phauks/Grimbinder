import type { ScriptVoteTally } from '#lib/core/sync/script-vote.ts';

const TITLES = {
	script: 'room.scriptVote.title',
	mode: 'room.scriptVote.modeTitle',
	rules: 'room.scriptVote.rulesTitle',
	game: 'room.scriptVote.gameTitle'
} as const;

/**
 * What the room is voting on, the byline under Room vote's title on /vote and its sheet
 * (Trevor, 2026-12-18: one title, the band's one byline under it): the next game before a
 * vote opens, then the open vote's subject.
 */
export function voteTitleKey(
	tally: ScriptVoteTally | undefined
): (typeof TITLES)[keyof typeof TITLES] {
	return TITLES[tally ? (tally.subject ?? 'script') : 'game'];
}
