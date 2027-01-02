<script lang="ts">
	import type { StreamGame } from '#lib/core/stream/stream-protocol.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import { prediction } from './prediction.ts';

	/**
	 * Ending the stream of a game whose winner the app can't tell, such as one on the open table: the
	 * streamer says who won, which settles the Twitch prediction (plan M227). With Nobody, everyone
	 * gets their points back.
	 */
	interface Props {
		open?: boolean;
		room: string;
		seats: StreamGame['seats'];
		onend: () => void;
	}
	let { open = $bindable(false), room, seats, onend }: Props = $props();

	const NOBODY = 'nobody';
	/** Empty until they have said. */
	let winner = $state('');
	const options = $derived([
		...seats.map(({ seatId, name, number }) => ({
			value: seatId,
			label: name ?? t('stream.page.player', { number })
		})),
		{ value: NOBODY, label: t('twitch.won.nobody') }
	]);

	function end(): void {
		prediction
			.settle(room, winner === NOBODY ? undefined : winner)
			.catch((error: unknown) => console.warn('twitch', error));
		open = false;
		onend();
	}
</script>

<Dialog bind:open title={t('twitch.won')}>
	<p>{t('twitch.won.how')}</p>
	<ChoiceGroup
		label={t('twitch.won')}
		{options}
		value={winner}
		onChange={(value) => (winner = value)}
	/>
	{#snippet actions()}<ModalActions
			onCancel={() => (open = false)}
			onConfirm={end}
			confirmLabel={t('stream.end')}
			disabled={!winner}
		/>{/snippet}
</Dialog>

<style>
	p {
		margin: 0;
	}
</style>
