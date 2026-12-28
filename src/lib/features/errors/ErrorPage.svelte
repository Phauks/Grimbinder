<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import SignScreen from '#lib/features/shell/SignScreen.svelte';
	import { loadAfresh, staleBuild } from '#lib/features/offline/stale-build.svelte.ts';
	import { errorLog } from './report.svelte.ts';

	const notFound = $derived(page.status === 404);

	onMount(() => {
		// The page's code was gone (a newer build replaced it): load it afresh on the build the
		// service worker holds, rather than show an error (stale-build.svelte.ts).
		if (staleBuild.current && !notFound && loadAfresh(location.href)) return;
	});
</script>

<!-- boot-failure.js looks for `page-failed`: with a file missing, the app tries to start again. -->
<SignScreen
	testid={notFound ? 'not-found' : 'page-failed'}
	heading={notFound ? t('errors.pageNotFound') : t('errors.somethingWentWrong')}
>
	<p>{notFound ? t('errors.notFoundLine') : t('errors.pageFailedDetail')}</p>
	{#snippet ways()}
		<Button variant="accent" icon="home" href={resolve('/')} data-way-back
			>{t('errors.home')}</Button
		>
		{#if notFound}
			<Button variant="quiet" icon="library" href={resolve('/library')}
				>{t('shell.navLibrary')}</Button
			>
			<Button
				variant="quiet"
				icon="report"
				onclick={() => reportDialog.show({ kind: 'bug', title: t('errors.pageNotFound') })}
				>{t('errors.diag.report')}</Button
			>
		{:else}
			<Button variant="quiet" onclick={() => errorLog.showDetails()}>{t('errors.details')}</Button>
		{/if}
	{/snippet}
</SignScreen>
