<script lang="ts">
	import type { WorkshopDownload, WorkshopVersion } from '#lib/core/workshop/workshop.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import CompareDialog from './CompareDialog.svelte';
	import { fetchItemPage } from './workshop-api.ts';
	import type { NewerVersion } from './workshop-publish.svelte.ts';

	/**
	 * Someone published after this person started: asks before going over it (Trevor, 2026-12-27),
	 * with the two files side by side for whoever wants to see what they'd lose.
	 */
	interface Props {
		open: boolean;
		id: string;
		newer: NewerVersion;
		/** What would be published. */
		mine: Pick<WorkshopDownload, 'file' | 'tests' | 'languages'>;
		onConfirm: () => void;
	}
	let { open = $bindable(), id, newer, mine, onConfirm }: Props = $props();

	let versions = $state.raw<readonly WorkshopVersion[]>([]);
	let comparing = $state(false);
	let loading = $state(false);

	async function compare() {
		loading = true;
		try {
			versions = (await fetchItemPage(id))?.versions ?? [];
			comparing = versions.length > 0;
		} catch (e) {
			toast(t('workshop.compare.failed'), errorMessage(e));
		} finally {
			loading = false;
		}
	}
</script>

<ConfirmDialog
	bind:open
	title={newer.message}
	description={t('workshop.publish.newer.body')}
	{onConfirm}
>
	<Button variant="quiet" icon="changes" disabled={loading} onclick={() => void compare()}>
		{t('workshop.compare.seeChanges')}
	</Button>
</ConfirmDialog>

{#if comparing}
	<CompareDialog bind:open={comparing} {id} {versions} from={newer.newest} {mine} />
{/if}
