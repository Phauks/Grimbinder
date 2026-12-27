<script lang="ts">
	// Days beside the changes (Trevor, 2026-12-25, mockup B): choose a day to read it, with a
	// search over all of them and what the last update brought on top. Where the window has no
	// room for both, the days are the page and a day opens in a sheet.
	import { MediaQuery } from 'svelte/reactivity';
	import { buildInfo } from '#lib/build-info.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import UpdateChanges from '#lib/features/about/UpdateChanges.svelte';
	import { changeHistory, changelogReleases, changesAfter } from '#lib/features/about/changelog.ts';
	import { previousBuild } from '#lib/features/about/seen-builds.ts';
	import type { BuildCommit } from '#lib/features/about/update-notes.ts';

	/** The most matches "All matches" lists: a single letter matches nearly every change. */
	const MATCHES_SHOWN = 100;

	interface View {
		key: string;
		title: string;
		count: number;
		commits: BuildCommit[];
		complete: boolean;
		/** The last update brought some of it. */
		fresh: boolean;
	}

	const since = changesAfter(changeHistory.changes, previousBuild(buildInfo.commit));
	const fresh = new Set(since.map((change) => change.sha));
	const newestYear = changeHistory.changes[0]?.date.slice(0, 4);

	/** A YYYY-MM-DD day in the reader's language; the day is UTC's, as the history records it. */
	const dayName = (date: string) =>
		intl.date(Date.parse(`${date}T00:00:00Z`), {
			weekday: 'long',
			month: 'long',
			day: 'numeric',
			...(date.startsWith(newestYear ?? '') ? {} : { year: 'numeric' }),
			timeZone: 'UTC'
		});

	let query = $state('');
	const needle = $derived(query.trim().toLowerCase());
	const matched = $derived(
		needle
			? changeHistory.changes.filter((change) =>
					`${change.subject} #${change.pr ?? ''}`.toLowerCase().includes(needle)
				)
			: changeHistory.changes
	);
	/** Across every day: the matches of a search, else what the last update brought. */
	const top = $derived.by((): View | undefined => {
		if (needle && matched.length > 0)
			return {
				key: 'matches',
				title: t('shell.allMatches'),
				count: matched.length,
				commits: matched.slice(0, MATCHES_SHOWN),
				complete: matched.length <= MATCHES_SHOWN,
				fresh: false
			};
		if (!needle && since.length > 0)
			return {
				key: 'since',
				title: t('shell.sinceUpdate'),
				count: since.length,
				commits: since,
				complete: true,
				fresh: false
			};
		return undefined;
	});
	/** A group per release (unreleased changes have no name), each with its days. */
	const releases = $derived(
		changelogReleases(
			{ changes: matched, complete: changeHistory.complete },
			buildInfo.version
		).map((release) => ({
			version: release.version,
			days: release.days.map(({ date, changes }): View => {
				return {
					key: `${release.version ?? ''}:${date}`,
					title: dayName(date),
					count: changes.commits.length,
					commits: changes.commits,
					complete: changes.complete,
					fresh: changes.commits.some((commit) => fresh.has(commit.sha))
				};
			})
		}))
	);
	const views = $derived([...(top ? [top] : []), ...releases.flatMap((release) => release.days)]);

	let chosen = $state<string>();
	const current = $derived(views.find((view) => view.key === chosen) ?? views[0]);

	/** Side by side: the window has room for the days and a list of changes. */
	const beside = new MediaQuery('min-width: 60rem', false);
	let open = $state(false);

	function choose(view: View) {
		chosen = view.key;
		open = !beside.current;
	}
</script>

<svelte:head>
	<title>{t('shell.changelogTitle')}</title>
</svelte:head>

{#snippet search()}
	<SearchField
		label={t('shell.searchChanges')}
		placeholder={t('shell.searchChanges')}
		bind:value={query}
		shortcut
		testid="changelog-search"
	/>
{/snippet}

{#snippet row(view: View)}
	<li>
		<button
			type="button"
			class="row"
			aria-pressed={beside.current ? view.key === current?.key : undefined}
			onclick={() => choose(view)}
		>
			<span class="name">{view.title}</span>
			{#if view.fresh}<span class="new">{t('shell.changeNew')}</span>{/if}
			<CountBadge count={view.count} />
		</button>
	</li>
{/snippet}

{#snippet days()}
	<div class="days" data-testid="changelog-days">
		<PageSection title={t('shell.changelogDays')} card scroll={beside.current}>
			{#if views.length === 0}
				{#if needle}
					<NoneState icon="search" text={t('none.matches')} />
				{:else}
					<NoneState icon="changes" text={t('none.changes')} />
				{/if}
			{:else}
				<div>
					{#if top}<ul class="rows top">{@render row(top)}</ul>{/if}
					{#each releases as release (release.version)}
						{#if release.version}<h3>v{release.version}</h3>{/if}
						<ul class="rows">
							{#each release.days as view (view.key)}{@render row(view)}{/each}
						</ul>
					{/each}
				</div>
			{/if}
		</PageSection>
	</div>
{/snippet}

{#snippet list(view: View)}
	<UpdateChanges
		changes={{ commits: view.commits, complete: view.complete }}
		fresh={view.key === 'since' ? undefined : fresh}
	/>
{/snippet}

<Page title={t('shell.changelog')} fill={beside.current}>
	{#if beside.current}
		<div class="beside">
			<div class="side">
				{@render search()}
				{@render days()}
			</div>
			<div class="shown" data-testid="changelog-changes">
				{#if current}
					<PageSection title={current.title} card scroll>
						{#snippet aside()}<CountBadge count={current.count} />{/snippet}
						{#key current.key}{@render list(current)}{/key}
					</PageSection>
				{/if}
			</div>
		</div>
	{:else}
		<div class="narrow">
			{@render search()}
			{@render days()}
		</div>
		<BottomSheet bind:open title={current?.title ?? ''} height="92dvh">
			{#if current}{@render list(current)}{/if}
		</BottomSheet>
	{/if}
</Page>

<style>
	.beside {
		display: grid;
		grid-template-columns: calc(21 * var(--u)) minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr);
		gap: var(--space-4);
		height: 100%;
		min-height: 0;
	}
	.side,
	.shown,
	.narrow {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
		min-height: 0;
	}
	.beside .days {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.rows {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.top {
		border-bottom: var(--card-border);
		margin-bottom: var(--space-1);
		padding-bottom: var(--space-1);
	}
	h3 {
		margin: var(--space-3) 0 var(--space-1);
		color: var(--heading);
		font-size: 1rem;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		min-height: var(--tap-target);
		padding: 0 var(--space-3);
		border: 0;
		border-radius: var(--radius-sm);
		background-color: transparent;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.row[aria-pressed='true'] {
		background: var(--surface-selected);
		color: var(--heading);
		font-weight: 700;
	}
	.name {
		flex: 1;
		min-width: 0;
	}
	.new {
		color: var(--heading);
		font-size: 0.8em;
		font-weight: 700;
	}
</style>
