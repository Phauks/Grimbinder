<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { ShownFlags } from '#lib/core/profile/flags.ts';
	import NameFlags from '#lib/ui/flags/NameFlags.svelte';
	import SignalBars from '#lib/ui/icons/SignalBars.svelte';

	/**
	 * A player's name inside a line of text: the same neutral pill as the name under a seat's
	 * token (PlayerNameMark), so a name looks the same on the board, in sheets and in
	 * sentences (Trevor, 2026-10-24: "wherever we invoke a player name, we should use the
	 * player name badge that is on the grim"). Sized like CharacterBadge, so it never makes a
	 * line taller, and it never wraps: a long name ends in "…" inside the pill.
	 */
	interface Props {
		name: PlayerName;
		/** Their flags beside their name, where a profile shows them (never on a shared screen). */
		flags?: ShownFlags;
		/** Their connection is slow in the call: signal bars before their name. */
		slow?: boolean;
		/** The colour they picked for their name (core/profile/name-colour.ts), where people talk. */
		colour?: string;
	}

	let { name, flags, slow = false, colour }: Props = $props();
</script>

<!-- eslint-disable grim/names-as-badges -- this is the badge -->
<span class="player-badge" data-testid="player-badge"
	>{#if slow}<SignalBars slow label={t('common.slowConnection')} />{/if}<span
		class={['trim', colour && 'name-ink']}
		style:--name-colour={colour}>{name}</span
	><NameFlags {flags} /></span
>

<style>
	.player-badge {
		display: inline-flex;
		align-items: center;
		gap: 0.45em;
		max-width: 100%;
		min-width: 0;
		height: calc(1.3em * var(--inline-name-badge, 1));
		padding: 0 calc(0.5em * var(--inline-name-badge, 1));
		box-sizing: border-box;
		border-radius: var(--radius-full);
		/* The seat pill's colours and edge (PlayerNameMark's rect). */
		background: var(--surface-raised);
		box-shadow: var(--button-ring);
		color: var(--on-surface);
		font-family: var(--font-player);
		font-size: 0.92em;
		font-weight: 600;
		line-height: 1;
		/* Centred on the text's x-height, like CharacterBadge (grim-games-ui-rules). */
		vertical-align: middle;
	}
	/*
	 * Centred on the letters, not the font's line box (Trevor, 2026-11-02), as CharacterBadge
	 * does: trimmed to cap height and baseline, with the same room added back above and below
	 * so descenders are not clipped. A long name ends in "…" inside the pill.
	 */
	.trim {
		display: block;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		text-box: trim-both cap alphabetic;
		padding-block: 0.3em;
		margin-block: -0.3em; /* overlap-ok: an inline badge, kept inside the line height */
	}
</style>
