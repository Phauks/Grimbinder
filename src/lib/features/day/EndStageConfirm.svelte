<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';

	/**
	 * Asks before a slow game's day or night ends early (plan M198), since players who haven't
	 * looked today lose their chance to vote or answer. Asked from the timer and from the bank.
	 */
	const phase = roomHost().phase;

	function end(): void {
		if (!phase.endStageAt(0)) toast(t('room.transfer.failed'));
	}
</script>

<ConfirmDialog
	bind:open={phase.askEnd}
	title={t(phase.stage?.kind === 'night' ? 'day.slow.endNight' : 'day.slow.endDay')}
	description={t(phase.stage?.kind === 'night' ? 'day.slow.endNightHelp' : 'day.slow.endDayHelp')}
	boardInView
	onConfirm={end}
/>
