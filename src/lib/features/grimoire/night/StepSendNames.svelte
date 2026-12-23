<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { useNightSend } from '#lib/features/show/night-send.svelte.ts';

	/**
	 * Whether the next card sent from this step says which character it comes from (Trevor,
	 * 2026-12-23: "chef getting 2 would see chef. But amnesiac and cannibal would not see that"):
	 * on, and turned off for one send. Only where the player may know it (`infoSource`).
	 */
	const send = useNightSend();
</script>

{#if send?.on && send.hasSource}
	<div class="names" data-testid="step-send-names">
		<Toggle
			label={t('show.send.named')}
			checked={send.named}
			onChange={(on) => (send.named = on)}
		/>
	</div>
{/if}

<style>
	.names {
		margin-top: var(--space-1);
	}
</style>
