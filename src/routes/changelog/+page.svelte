<script lang="ts">
	import { onMount } from 'svelte';
	import { buildInfo } from '#lib/build-info.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Placeholder from '#lib/ui/primitives/Placeholder.svelte';
	import ChangelogDays from '#lib/features/about/ChangelogDays.svelte';
	import { historyOf, type ChangeHistory } from '#lib/features/about/changelog.ts';
	import { fetchHistory } from '#lib/features/about/change-history.ts';

	/** Undefined while it loads, null when it couldn't be. */
	let history = $state.raw<ChangeHistory | null>();
	onMount(async () => {
		const all = await fetchHistory();
		history = all && historyOf(all, buildInfo.commit);
	});
</script>

{#if history}
	<ChangelogDays {history} />
{:else}
	<Page>
		{#if history === null}
			<NoneState icon="changes" text={t('shell.changelogFailed')} />
		{:else}
			<p class="visually-hidden" role="status">{t('shell.changelogLoading')}</p>
			<Placeholder lines={12} />
		{/if}
	</Page>
{/if}
