/**
 * What the app does at each step of a game, one line each, from the game's parts as it plays
 * them: How it plays draws them on its flowchart, and the Helper lists them under a draft.
 */
import type { GameParts } from '#lib/core/data/ruleset/types.ts';
import { teamWins } from '#lib/features/modes/win-words.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

type Parts = Partial<GameParts>;

/** Who runs the game, in its own words. */
export const hostOf = (parts: Parts) => parts.terms?.host ?? t('modes.designer.aHost');
const roleOf = (parts: Parts) => (parts.terms?.role ?? t('modes.designer.aRole')).toLowerCase();

export const dealLine = (parts: Parts): string =>
	parts.setup && !parts.setup.counts
		? t('modes.designer.dealFree', { host: hostOf(parts), role: roleOf(parts) })
		: t('modes.designer.dealTable', { role: roleOf(parts) });

/** Whether the app can read the night aloud, so nobody has to run it. */
export const nightNarrated = (parts: Parts): boolean => !!parts.host && parts.host.by !== 'person';

export const nightLine = (parts: Parts): string =>
	t(nightNarrated(parts) ? 'modes.designer.nightNarrated' : 'modes.designer.nightHost', {
		host: hostOf(parts)
	});

/** Whether the app counts a vote by day. */
export const dayCounted = (parts: Parts): boolean => !!parts.day && parts.day.kind !== 'none';

export function dayLine(parts: Parts): string {
	const day = parts.day;
	if (!day || day.kind === 'none') return t('modes.designer.dayNone', { host: hostOf(parts) });
	const votes = t(`modes.designer.votes.${day.votes}`);
	const outcome = parts.terms?.elimination ?? t('modes.designer.anElimination');
	return t(day.kind === 'block' ? 'modes.designer.dayBlock' : 'modes.designer.dayMajority', {
		votes,
		outcome
	});
}

export function deathLine(parts: Parts): string {
	const death = parts.death;
	if (!death) return '';
	return [
		death.reveal === 'character'
			? t('modes.designer.deathShown', { role: roleOf(parts) })
			: t('modes.designer.deathHidden'),
		t(death.speak ? 'modes.designer.deathSpeak' : 'modes.designer.deathSilent'),
		t(death.vote === 'once' ? 'modes.designer.deathVote' : 'modes.designer.deathNoVote')
	].join(', ');
}

/** How each team wins. */
export const winLines = (parts: Parts): { id: string; name: string; line: string }[] =>
	(parts.alignments ?? []).map((team) => ({
		id: team.id,
		name: team.name,
		line: parts.types
			? teamWins({ types: parts.types, alignments: parts.alignments ?? [] }, team)
			: ''
	}));
