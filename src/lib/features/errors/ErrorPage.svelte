<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Character } from '#lib/core/data/index.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import { reportDialog } from '#lib/features/reports/report-dialog.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { loadAfresh, staleBuild } from '#lib/features/offline/stale-build.svelte.ts';
	import { errorLog } from './report.svelte.ts';

	const notFound = $derived(page.status === 404);
	// Page not found is a joke about the Rodeo Clown (Trevor, 2026-10-18): the first time you die, you don't.
	let clown = $state.raw<Character>();

	onMount(() => {
		// The page's code was gone (a newer build replaced it): load it afresh on the build the
		// service worker holds, rather than show an error (stale-build.svelte.ts).
		if (staleBuild.current && !notFound && loadAfresh(location.href)) return;
		if (notFound) {
			loadOfficialData()
				.then((data) => (clown = data.byId.get('rodeoclown')))
				.catch(() => {});
		}
	});
</script>

{#if notFound}
	<!-- Compact (Trevor, 2026-10-19): the Fool and the joke on the left, a thin line, the ways out
	     stacked on the right. No Back: the sidebar navigates. -->
	<Page title={t('errors.pageNotFound')}>
		<div class="not-found" data-testid="not-found">
			<figure class="clown">
				<!-- The icon's box is reserved while the character data loads. -->
				<div class="icon">
					{#if clown}
						<CharacterPiece template="icon" character={clown} />
					{/if}
				</div>
				<figcaption>{t('errors.notFoundJoke')}</figcaption>
			</figure>
			<div class="divider" aria-hidden="true"></div>
			<nav class="ways-out" aria-label={t('errors.pageNotFound')}>
				<Button variant="quiet" icon="library" href={resolve('/library')}
					>{t('shell.navLibrary')}</Button
				>
				<Button
					variant="quiet"
					icon="report"
					onclick={() => reportDialog.show({ kind: 'bug', title: t('errors.pageNotFound') })}
					>{t('errors.diag.report')}</Button
				>
				<Button icon="home" href={resolve('/')}>{t('errors.home')}</Button>
			</nav>
		</div>
	</Page>
{:else}
	<!-- The ways out under the words, in the page, not its title row (Trevor, 2026-12-18). -->
	<Page title={t('errors.somethingWentWrong')}>
		<p>{t('errors.pageFailedDetail')}</p>
		<div class="failed-ways">
			<Button variant="quiet" onclick={() => errorLog.showDetails()}>{t('errors.details')}</Button>
			<Button icon="home" href={resolve('/')}>{t('errors.home')}</Button>
		</div>
	</Page>
{/if}

<style>
	.not-found {
		display: grid;
		/* The ways out keep their labels on one line; the Fool and the joke take what is left. */
		grid-template-columns: minmax(0, 1fr) auto auto;
		align-items: center;
		align-content: start;
		gap: calc(var(--u) * 2);
		margin: calc(var(--u) * 3) 0;
	}

	.clown {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: calc(var(--u) * 2);
		margin: 0;
		text-align: center;
	}

	.icon {
		width: min(calc(var(--u) * 20), 30vw);
		aspect-ratio: 1;
	}

	figcaption {
		font-style: italic;
	}

	.divider {
		align-self: stretch;
		border-left: 1px solid var(--border);
	}

	.failed-ways {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.ways-out {
		display: flex;
		flex-direction: column;
		gap: calc(var(--u) * 2);
		white-space: nowrap;
	}
</style>
