<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import type { RoomPlayer } from './player.svelte.ts';
	import { RoomClaim, takeRoom } from './room-transfer.svelte.ts';

	/**
	 * The players chose this device to run the game while its Storyteller is away (StandInCard):
	 * what that means, then the room and its game are this device's.
	 */
	let { open = $bindable(), player }: { open: boolean; player: RoomPlayer } = $props();

	const offer = $derived(player.view?.standIn?.offer);
	const storyteller = $derived(player.view?.public?.storytellerName);

	let claim = $state.raw<RoomClaim>();
	$effect(() => {
		if (!open) return;
		const next = new RoomClaim(player.code, true);
		claim = next;
		// The room tells this device's view first, which closes this: the game is still on its way.
		return () => {
			if (!next.taking) next.stop();
		};
	});

	async function run() {
		const taken = claim;
		if (!taken) return;
		if (!(await takeRoom(taken)) && open) return;
		taken.stop();
		open = false;
	}
</script>

<Dialog bind:open title={t('room.standIn.run')}>
	<p class="about" data-testid="run-game">
		{#if offer}
			{t('room.standIn.agreed', { agreed: offer.agreed, players: offer.players })}
			{#if offer.seated}{t('room.standIn.seatGoes')}{/if}
		{/if}
		{storyteller ? t('room.standIn.back', { name: storyteller }) : t('room.standIn.backHost')}
	</p>
	<ModalActions
		onCancel={() => (open = false)}
		onConfirm={() => void run()}
		disabled={!claim?.details || claim.taking}
		confirmLabel={t('room.standIn.take')}
	/>
</Dialog>

<style>
	.about {
		margin: 0;
	}
</style>
