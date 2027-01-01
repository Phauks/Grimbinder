<script lang="ts">
	import type { ScheduleSummary } from '#lib/core/schedule/schedule.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { clockText } from './schedule-text.ts';

	/** Asked before a seat that starts close to another game of yours (plan M242). */
	let {
		open = $bindable(false),
		clash,
		onConfirm
	}: {
		open?: boolean;
		/** The other game; kept while the dialog closes. */
		clash: ScheduleSummary | undefined;
		onConfirm: () => void;
	} = $props();

	const description = $derived(
		clash
			? t(clash.role === 'host' ? 'schedule.clash.hosting' : 'schedule.clash.going', {
					name: clash.name,
					time: clockText(clash.at)
				})
			: ''
	);
</script>

<ConfirmDialog bind:open title={t('schedule.clash.title')} {description} {onConfirm} />
