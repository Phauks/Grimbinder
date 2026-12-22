<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { gameCallOf } from './game-call.svelte.ts';

	/**
	 * Opens this device's voice and video set-up (CallSetup), beside its microphone and camera:
	 * on your own face, or in the top bar of a game that puts your face on your seat. It turns
	 * into a warning while something stops this device from being heard or seen.
	 */
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const trouble = $derived(
		!!call && (!!(call.problem ?? call.keeper.problem) || call.keeper.silent > 0)
	);
</script>

{#if gameCall && call}<IconButton
		outlined
		icon={trouble ? 'warning' : 'settings'}
		label={t(trouble ? 'voice.setup.trouble' : 'voice.setup.title')}
		disabled={!call.on}
		data-testid="call-setup-open"
		onclick={() => (gameCall.setupOpen = true)}
	/>{/if}
