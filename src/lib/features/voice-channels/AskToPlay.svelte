<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import { channelCall } from './channel-call.svelte.ts';
	import { goToGame } from './go-to-game.ts';

	/** Someone started a game from the channel this device is in: play, or stay and talk. */
	const game = $derived(channelCall.asked);
	const channel = $derived(channelCall.place?.name ?? '');
	const stay = () => (channelCall.asked = undefined);
	function play(): void {
		const to = game;
		stay();
		if (to) goToGame(to);
	}
</script>

<Dialog
	bind:open={() => !!game, (open) => !open && stay()}
	title={t('voice-channels.playWith', { name: game?.by ?? '' })}
	description={t('voice-channels.playWithLine', { name: game?.by ?? '', channel })}
>
	<div class="answers" data-testid="ask-to-play">
		<Button variant="quiet" onclick={stay}>{t('voice-channels.stay', { name: channel })}</Button>
		<Button variant="accent" onclick={play}>{t('voice-channels.playYes')}</Button>
	</div>
</Dialog>

<style>
	.answers {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(10rem, 100%), 1fr));
		gap: var(--space-3);
		margin-block-start: var(--space-4);
	}
</style>
