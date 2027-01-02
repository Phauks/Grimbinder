<script lang="ts">
	import { STREAM_CHAT } from '#lib/core/protocol/reports/reports-protocol.ts';
	import { isCo } from '#lib/core/sync/room-voice.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';

	/**
	 * Stream this game: anyone in the room, once whoever runs it allows streaming. They agree to
	 * the rules first, once a game, then get their link (StreamDialog). In place and off until
	 * streaming is allowed and a game is on, and while someone else streams. Under it, anyone else can report the
	 * stream, so an admin can end it.
	 */
	interface Props {
		call: VoiceCall | undefined;
	}
	let { call }: Props = $props();
	const live = $derived(call?.stream?.live);
	const mine = $derived(!!live && live.by === call?.you);
	let open = $state(false);

	function report(): void {
		if (!call?.code) return;
		reportDialog.show({
			kind: 'removal',
			title: t('stream.mark'),
			message: { chat: STREAM_CHAT, line: call.code }
		});
	}
</script>

<Button
	variant="quiet"
	icon="stream"
	disabled={!call?.stream?.on || !call.stream.game || (!!live && !mine) || isCo(call.you)}
	onclick={() => (open = true)}
	data-testid="stream-this">{t('stream.this')}</Button
>
<Button
	variant="quiet"
	icon="report"
	disabled={!live || mine || !call?.code}
	onclick={report}
	data-testid="stream-report">{t('stream.report')}</Button
>
<LazyDialog load={() => import('./StreamDialog.svelte')} bind:open {call} />
