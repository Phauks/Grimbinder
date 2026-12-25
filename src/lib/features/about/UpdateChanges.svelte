<script lang="ts">
	// What a waiting build brings: in the update card and in About (Trevor, 2026-10-19). A
	// merged PR shows as its number and title and opens the PR (Trevor, 2026-10-20).
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { REPOSITORY_URL } from './report-issue.ts';
	import { shownSubject, type BuildCommit, type Changes } from './update-notes.ts';

	/** `fresh`: the commits to mark "New", those the last update brought (the Changelog). */
	let { changes, fresh }: { changes: Changes; fresh?: ReadonlySet<string> } = $props();

	// A line for several direct commits opens the history from its newest one.
	const link = (commit: BuildCommit) =>
		commit.pr
			? `${REPOSITORY_URL}/pull/${commit.pr}`
			: `${REPOSITORY_URL}/${commit.commits ? 'commits' : 'commit'}/${commit.sha}`;
</script>

<div class="list" data-testid="update-changes">
	{#if changes.commits.length > 0}
		<ul>
			{#each changes.commits as commit (commit.sha)}
				<li data-sha={commit.sha}>
					<!-- External GitHub link, not an app route. -->
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
					<a href={link(commit)} target="_blank" rel="noopener">
						<span class="subject">{shownSubject(commit.subject)}</span>
						<span class="end">
							{#if fresh?.has(commit.sha)}<span class="new">{t('shell.changeNew')}</span>{/if}
							<span class="sha">{commit.pr ? `#${commit.pr}` : commit.sha.slice(0, 7)}</span>
						</span>
					</a>
				</li>
			{/each}
		</ul>
		{#if !changes.complete}<p class="more">{t('shell.olderChanges')}</p>{/if}
	{:else}
		<NoneState icon="changes" text={t('none.changes')} />
	{/if}
</div>

<style>
	ul {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* A line between changes, as between other stacked rows (Reference's token rows). */
	li + li {
		border-top: var(--card-border);
	}
	/* The whole row is the link, so each commit is one comfortable tap. */
	a {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		padding-block: var(--space-1);
		color: inherit;
		text-decoration: none;
	}
	/* The number stands at the row's end, quiet: the title is what people read. */
	.end {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.sha {
		color: var(--on-surface-muted);
		font-size: 0.8em;
		font-variant-numeric: tabular-nums;
	}
	.new {
		color: var(--heading);
		font-size: 0.8em;
		font-weight: 700;
	}
	/* A title with a long unbroken word (a commit hash) wraps instead of widening the page. */
	.subject {
		overflow-wrap: anywhere;
	}
	.more {
		margin: var(--space-1) 0 0;
		color: var(--on-surface-muted);
	}
</style>
