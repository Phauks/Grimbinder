<script lang="ts">
	import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import SeatSheetRow from '#lib/features/player/SeatSheetRow.svelte';
	import { playersDialog } from '#lib/features/room/players-dialog.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import TalkRow from './TalkRow.svelte';

	/**
	 * The Storyteller, who has no seat, opened from their face in the middle of a player's board
	 * (Trevor, 2026-12-24: "Need to be able to select storyteller for players so they can request
	 * a private chat"): a private talk, as with a player's seat, or a message.
	 */
	interface Props {
		open: boolean;
	}
	let { open = $bindable() }: Props = $props();
	const close = () => (open = false);
	function write() {
		close();
		playersDialog.showChat(STORYTELLER);
	}
</script>

<BottomSheet bind:open title={t('voice.call.storyteller')}>
	<TalkRow who={STORYTELLER} onsent={close} />
	<SeatSheetRow label={t('voice.chat.title')} testid="storyteller-write">
		<span><Button icon="messages" onclick={write}>{t('day.stepMessage')}</Button></span>
	</SeatSheetRow>
</BottomSheet>
