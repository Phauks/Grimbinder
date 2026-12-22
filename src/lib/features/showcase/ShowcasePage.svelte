<script lang="ts">
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { describeThrown } from '#lib/features/errors/app-error.ts';
	import ErrorBoundary from '#lib/features/errors/ErrorBoundary.svelte';
	import { reportError } from '#lib/features/errors/report.svelte.ts';
	import { loadOfficialData } from '#lib/features/characters/game-data.svelte.ts';
	import type { FrameTarget } from '#lib/features/shell/app-frame.ts';
	import AppFrame from '#lib/features/shell/AppFrame.svelte';
	import type { MessageKey } from '#lib/i18n/catalog.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import type { DemoGames } from './demo-game-ids.ts';
	import { loadDemoGames } from './demo-games.ts';
	import { SHOWCASE_GROUPS, type ShowcaseItem } from './showcase-items.ts';

	/**
	 * The Features page (plan M95, Trevor 2026-12-16: option A): every part of the app in a
	 * list, and the real app beside it showing the one picked, in a demo game under way or on
	 * its own page. A computer or a tablet held sideways has the list on the left and the app on
	 * the right; a phone has the app on top and the list under it, each scrolling by itself.
	 */
	// A list's words never take values, as in NavList.
	const label = (key: MessageKey): string => (t as (key: MessageKey) => string)(key);
	const all = SHOWCASE_GROUPS.flatMap((g) => g.items);
	let selected = $state(all[0].id);
	let games = $state<DemoGames>();
	let error = $state<string>();

	/** Side by side: the window has room for the list beside a tablet's screen. */
	const beside = new MediaQuery('min-width: 60rem', false);
	let width = $state(0);
	let height = $state(0);
	/** Beside the list: a tablet's screen held sideways, scaled to fit the column. */
	const TABLET = { width: 1024, height: 768 };
	/** CSS pixels: the frame's border (DeviceFrame's inset). */
	const FRAME_EDGE = 6;
	/**
	 * Over the list on a phone: the whole of its row, a little over half the page, so the app
	 * lays out as it would on a screen of that size.
	 */
	const phoneScreen = $derived({
		width: Math.max(width - FRAME_EDGE, 1),
		height: Math.max(height - FRAME_EDGE, 1)
	});

	const item = $derived(all.find((i) => i.id === selected) ?? all[0]);
	const targetOf = (to: ShowcaseItem['target'], demo: DemoGames): FrameTarget =>
		'page' in to ? { page: to.page } : { gameId: demo[to.demo], view: to.view };
	const target = $derived(games ? targetOf(item.target, games) : undefined);

	onMount(async () => {
		try {
			games = await loadDemoGames(await loadOfficialData());
		} catch (e) {
			// Shown in place, so no corner card as well.
			error = describeThrown(e).message;
			reportError(e, { area: 'showcase', notify: false });
		}
	});
</script>

<Page title={t('showcase.title')} wide fill>
	<ErrorBoundary area="showcase">
		<div class="showcase" class:beside={beside.current}>
			<div class="screen" bind:clientWidth={width} bind:clientHeight={height}>
				{#if error}
					<p role="alert">{t('showcase.loadError', { error })}</p>
				{:else if target}
					<AppFrame
						{target}
						device={beside.current ? TABLET : phoneScreen}
						room={width}
						title={t('showcase.screen')}
						testid="showcase-frame"
					/>
				{/if}
			</div>
			<div class="list" data-testid="showcase-list">
				{#each SHOWCASE_GROUPS as group (group.id)}
					<PageSection title={label(group.title)}>
						<ul class="rows">
							{#each group.items as row (row.id)}
								<li>
									<button
										type="button"
										class="row"
										aria-pressed={row.id === selected}
										data-showcase={row.id}
										onclick={() => (selected = row.id)}
									>
										<Icon name={row.icon} />
										<span class="text">
											<span class="name">{label(row.title)}</span>
											<span class="line">{label(row.line)}</span>
										</span>
									</button>
								</li>
							{/each}
						</ul>
					</PageSection>
				{/each}
			</div>
		</div>
	</ErrorBoundary>
</Page>

<style>
	/* A phone: the app on top, the list under it scrolling by itself. */
	.showcase {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: minmax(0, 55fr) minmax(0, 45fr);
		gap: var(--space-3);
		height: 100%;
		min-height: 0;
	}
	/* Side by side: the list on the left, the app on the right. */
	.showcase.beside {
		grid-template-columns: minmax(calc(18 * var(--u)), 1fr) minmax(0, 2.2fr);
		grid-template-rows: minmax(0, 1fr);
	}
	.showcase.beside .list {
		grid-row: 1;
		grid-column: 1;
	}
	.showcase.beside .screen {
		grid-row: 1;
		grid-column: 2;
	}
	.screen {
		min-width: 0;
		min-height: 0;
		contain: inline-size;
		overflow: hidden;
	}
	.list {
		min-height: 0;
		overflow-y: auto;
		display: grid;
		align-content: start;
		gap: var(--space-3);
	}
	.rows {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: flex;
		align-items: start;
		gap: var(--space-2);
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--space-2);
		border: var(--control-border);
		border-radius: var(--card-radius);
		background: var(--surface);
		color: inherit;
		font: inherit;
		text-align: start;
	}
	.row[aria-pressed='true'] {
		border-color: var(--accent-edge);
		background: var(--surface-selected);
	}
	.text {
		display: grid;
		gap: var(--space-1);
	}
	.line {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
</style>
