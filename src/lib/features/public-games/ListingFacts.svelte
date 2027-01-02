<script lang="ts">
	import type { PublicGame } from '#lib/core/sync/public-games.ts';
	import { formatRoomCode } from '#lib/core/sync/room-code.ts';
	import { profileHref } from '#lib/features/friends/friend-links.ts';
	import { languageName } from '#lib/i18n/language-name.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import HostRating from '#lib/features/room/HostRating.svelte';
	import ProfileLinks from '#lib/features/player/ProfileLinks.svelte';
	import PingBars from './PingBars.svelte';
	import {
		dataText,
		regionName,
		seatsText,
		spectatorsAllowedText,
		startsText,
		talkText
	} from './public-game-text.ts';

	/** A listed game's facts, one label and value a row. */
	let { game, ping, now }: { game: PublicGame; ping: number | undefined; now: number } = $props();
</script>

<dl class="facts">
	<dt>{game.game?.host ?? t('public-games.colHost')}</dt>
	<dd>
		{#if game.host}<a class="link" href={profileHref(game.host)}>{game.host}</a>{:else}<NoneState
				inline
			/>{/if}
	</dd>
	{#if game.hostRating}
		<dt>{t('room.feedback.rating')}</dt>
		<dd><HostRating rating={game.hostRating} /></dd>
	{/if}
	{#if game.hostLinks?.length}
		<dt class="top">{t('player.links')}</dt>
		<dd class="wrap"><ProfileLinks links={game.hostLinks} look="pills" /></dd>
	{/if}
	<dt>{t('public-games.starts')}</dt>
	<dd>{startsText(game, now)}</dd>
	<dt>{t('public-games.seats')}</dt>
	<dd>{seatsText(game)}</dd>
	<dt>{t('public-games.joinCode')}</dt>
	<dd class="num" data-testid="public-game-code">{formatRoomCode(game.code)}</dd>
	<dt>{t('public-games.talk')}</dt>
	<dd>{talkText(game)}</dd>
	<dt>{t('public-games.language')}</dt>
	<dd>{languageName(game.listing.language)}</dd>
	<dt>{t('public-games.spectators')}</dt>
	<dd>{spectatorsAllowedText(game)}</dd>
	<dt>{t('public-games.connection')}</dt>
	<dd class="row">
		<PingBars ms={ping} />{#if game.country}<span class="muted">{regionName(game.country)}</span
			>{/if}
	</dd>
	<dt>{t('public-games.data')}</dt>
	<dd>{dataText(game)}</dd>
</dl>

<style>
	.facts {
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		margin: 0;
	}
	dt {
		color: var(--on-surface-muted);
	}
	dd {
		margin: 0;
		min-inline-size: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.wrap {
		white-space: normal;
	}
	/* Beside the first line of buttons, however many there are. */
	.top {
		align-self: start;
		line-height: var(--tap-target);
	}
	.num {
		font-variant-numeric: tabular-nums;
		letter-spacing: 0.05em;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 0.6em;
	}
	.muted {
		color: var(--on-surface-muted);
	}
	.link {
		color: var(--accent-text, var(--accent));
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}
</style>
