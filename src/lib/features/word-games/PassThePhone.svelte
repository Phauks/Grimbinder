<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import SecretCard from './SecretCard.svelte';

	/**
	 * One phone passed round the table (Trevor, 2026-12-17: "Each phone, plus pass one round"):
	 * the player named holds to see their card, drawn in a token's round face so seeing it moves
	 * nothing, then hands the phone on.
	 */
	interface Props {
		name: string;
		/** The last player to see their card: the button starts the game instead. */
		last: boolean;
		/** The last player's button, when the game goes on to something other than clues. */
		lastLabel?: string;
		onseen: () => void;
		/** What the card says, inside the token face. */
		children: Snippet;
	}

	let { name, last, lastLabel, onseen, children }: Props = $props();
</script>

<p class="lead">{t('word-games.passTo')}</p>
<p class="who"><PlayerBadge {name} /></p>
<div class="card">
	{#key name}
		<SecretCard label={t('word-games.holdToSee', { name })} {children} />
	{/key}
</div>
<div class="actions">
	<Button variant="accent" onclick={onseen}
		>{last ? (lastLabel ?? t('word-games.seenLast')) : t('word-games.seen')}</Button
	>
</div>

<style>
	.card {
		flex: 1;
		display: grid;
		place-items: center;
		min-height: 40dvh;
	}
</style>
