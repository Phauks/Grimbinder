<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import CardFace from './CardFace.svelte';
	import HoldToSee from '#lib/ui/primitives/HoldToSee.svelte';

	/**
	 * A player's secret card: held to see, drawn in a token's round face so seeing it moves
	 * nothing. On a phone passed round the next player's is a new card, never still held.
	 */
	interface Props {
		/** Whose card; left out on that player's own device. */
		name?: string;
		/** Told the first time it is held. */
		onseen?: () => void;
		/** What the card says, inside the token face. */
		children: Snippet;
	}

	let { name, onseen, children }: Props = $props();
</script>

{#key name}
	<HoldToSee
		label={name ? t('word-games.holdToSee', { name }) : t('word-games.holdYourCard')}
		tapLabel={name ? t('word-games.tapToSee', { name }) : t('word-games.tapYourCard')}
		onhold={(on) => on && onseen?.()}
		testid="word-game-card"
	>
		<CardFace testid="word-game-secret">{@render children()}</CardFace>
	</HoldToSee>
{/key}
