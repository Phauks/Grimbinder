<script lang="ts">
	import type { ShownChat } from '#lib/core/stream/stream-chat.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/** How many of the chat's guesses name this seat (plan M227); the most named is lit. */
	let { chat, seatId }: { chat: ShownChat | undefined; seatId: string } = $props();
	const share = $derived(chat?.shares[seatId]);
	const most = $derived(Math.max(...Object.values(chat?.shares ?? {}), 1));
</script>

{#if share}<span class="share" data-most={share === most || undefined} data-testid="chat-share"
		>{t('twitch.page.share', { share })}</span
	>{/if}

<style>
	.share {
		padding: 0.1em 0.55em 0.14em;
		border-radius: var(--radius-full);
		background: var(--surface-raised);
		box-shadow: 0 0 0 calc(0.16 * var(--v)) var(--twitch-mark);
		font-variant-numeric: tabular-nums;
		font-weight: 700;
		line-height: calc(1.2 * var(--line-spacing));
	}
	[data-most] {
		background: var(--twitch-mark);
		color: var(--on-service-mark);
	}
</style>
