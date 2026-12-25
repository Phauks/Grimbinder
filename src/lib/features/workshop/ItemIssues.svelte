<script lang="ts">
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import type { WorkshopItem } from '#lib/core/workshop/workshop.ts';
	import {
		withIssue,
		type WorkshopIssue,
		type WorkshopIssues
	} from '#lib/core/workshop/workshop-issues.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import ItemRow from '#lib/ui/layout/ItemRow.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import IssueDialog from './IssueDialog.svelte';
	import { sinceText } from './workshop-text.ts';

	/**
	 * An item page's Issues tab (round 2, approved by Trevor 2026-12-18): what people found wrong
	 * with it, the open ones first. A row opens the issue with its replies.
	 */
	interface Props {
		item: WorkshopItem;
		issues: WorkshopIssues;
		/** The signed-in account is the item's author, who closes issues. */
		mine: boolean;
		onNew: () => void;
		onChanged: (issues: WorkshopIssues) => void;
	}
	let { item, issues, mine, onNew, onChanged }: Props = $props();

	let showClosed = $state(false);
	let opened = $state<number | undefined>();
	const shown = $derived(issues.list.filter((issue) => issue.open || showClosed));

	const line = (issue: WorkshopIssue) =>
		t('workshop.issue.line', {
			n: issue.n,
			author: issue.author,
			when: sinceText(issue.at),
			version: versionLabel(issue.version),
			replies: t('workshop.issue.replies', { count: issue.replies })
		});
</script>

<div class="top">
	<Toggle
		label={t('workshop.issue.showClosed')}
		checked={showClosed}
		disabled={issues.list.every((issue) => issue.open)}
		onChange={(on) => (showClosed = on)}
	/>
	<Button icon="report" onclick={onNew}>{t('workshop.issue.new')}</Button>
</div>

{#if shown.length === 0}
	<NoneState icon="report" text={t('none.issues')} />
{:else}
	<ul class="rows" data-testid="workshop-issues">
		{#each shown as issue (issue.n)}
			<ItemRow
				icon={issue.open ? 'report' : 'check'}
				name={issue.title}
				line={line(issue)}
				onclick={() => (opened = issue.n)}
			>
				{#snippet state()}
					{issue.open
						? t('workshop.issue.isOpen')
						: issue.fixedIn
							? t('workshop.issue.fixedIn', { version: versionLabel(issue.fixedIn) })
							: t('workshop.issue.isClosed')}
				{/snippet}
			</ItemRow>
		{/each}
	</ul>
{/if}

{#if opened !== undefined}
	{@const n = opened}
	<IssueDialog
		bind:open={() => opened !== undefined, (open) => !open && (opened = undefined)}
		{item}
		{n}
		title={issues.list.find((issue) => issue.n === n)?.title ?? ''}
		{mine}
		onChanged={(issue) => onChanged(withIssue(issues, n, issue))}
	/>
{/if}

<style>
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-3);
		margin-bottom: var(--space-2);
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
</style>
