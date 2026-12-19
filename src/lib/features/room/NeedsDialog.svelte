<script lang="ts">
	import type { RoomNeed } from '#lib/core/sync/room-needs.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import NeedsList from './NeedsList.svelte';
	import { addForSession, addToLibrary } from './room-needs.svelte.ts';

	/**
	 * Asks a player about the Workshop items a game uses that they lack, on joining it or when
	 * the Storyteller adds one (Trevor, 2026-12-18): "Add to Library" or "Add for this Session".
	 * `onDone` runs after either; Cancel only closes.
	 */
	let {
		open = $bindable(false),
		code,
		needs,
		onDone
	}: {
		open?: boolean;
		code: string;
		needs: readonly RoomNeed[];
		onDone?: () => void;
	} = $props();

	let busy = $state(false);

	function session() {
		addForSession(code, needs);
		open = false;
		onDone?.();
	}

	async function library() {
		busy = true;
		try {
			await addToLibrary(code, needs);
			toast(t('room.needs.added'));
		} catch (e) {
			toast(t('room.needs.addFailed'), errorMessage(e));
		} finally {
			busy = false;
			open = false;
			onDone?.();
		}
	}
</script>

<Dialog bind:open title={t('room.needs.ask')}>
	<NeedsList {needs} />
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={() => void library()}
			disabled={busy}
			confirmIcon="download"
			confirmLabel={t('room.needs.addLibrary')}
		>
			{#snippet alternative()}
				<Button disabled={busy} onclick={session} data-testid="room-needs-session"
					>{t('room.needs.addSession')}</Button
				>
			{/snippet}
		</ModalActions>
	{/snippet}
</Dialog>
