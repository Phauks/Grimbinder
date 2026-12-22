<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import { YOU } from './call-faces.ts';
	import { gameCallOf } from './game-call.svelte.ts';

	/**
	 * Someone's hand is up to speak in the call (Trevor, 2026-12-22), with their place in line:
	 * on their seat, on their face and in the people lists. Nothing while it is down.
	 */
	interface Props {
		/** Their speaker id, or `you` for this device's own face. */
		who: string;
	}
	let { who }: Props = $props();
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const id = $derived(who === YOU ? call?.you : who);
	const place = $derived(call && id ? call.hands.indexOf(id) + 1 : 0);
</script>

{#if place}<span
		class="hand"
		role="img"
		aria-label={t('voice.hand.place', { place })}
		data-testid="hand-mark"><Icon name="callHand" />{place}</span
	>{/if}

<style>
	.hand {
		display: inline-flex;
		align-items: center;
		gap: 0.2em;
		padding: 0.25em 0.5em;
		border-radius: var(--radius-full);
		background: var(--heading);
		color: var(--surface);
		font-size: 0.9rem;
		font-weight: 700;
		line-height: 1;
	}
</style>
