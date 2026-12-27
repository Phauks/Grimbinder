<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import type { CallServersHere } from './call-servers.svelte.ts';

	/**
	 * Asks a computer's person before each move of the call to it (Trevor, 2026-12-26: "Requires
	 * consent of party if swapping to them for quality"). Closing it is a no, and so is no answer
	 * in a minute: the room then takes the question back. `CallSetup` mounts it.
	 */
	interface Props {
		servers: CallServersHere;
		open?: boolean;
	}
	let { servers, open = $bindable(false) }: Props = $props();
	const no = () => void servers.answer(false);
</script>

<Dialog bind:open={() => open, (now) => !now && no()} title={t('voice.servers.runTitle')}>
	<p data-testid="call-run-here">{t('voice.servers.runWhat')}</p>
	{#snippet actions()}
		<ModalActions
			onCancel={no}
			onConfirm={() => void servers.answer(true)}
			confirmLabel={t('voice.servers.runHere')}
			confirmIcon="callOpen"
		/>
	{/snippet}
</Dialog>

<style>
	p {
		margin: 0;
	}
</style>
