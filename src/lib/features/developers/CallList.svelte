<script lang="ts">
	import { resolve } from '$app/paths';
	import { apiCallsFor } from '#lib/core/api-guide/index.ts';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import MethodName from './MethodName.svelte';

	/** Every call by group, each a link to its own page; an admin key's calls for admins alone. */
	interface Props {
		/** The one shown beside the list: a call's id, or `start`. */
		current?: string;
	}
	let { current }: Props = $props();
	/** Beside a call, the list opens at that call's row, however far down it is. */
	const inView = (row: HTMLElement) => row.scrollIntoView({ block: 'nearest' });
	const href = (call: string) => resolve('/developers/[call]', { call });
</script>

<!-- Where a row opens a page of its own, not beside the list. -->
{#snippet chevron()}
	{#if !current}<span class="chevron"><Icon name="forward" /></span>{/if}
{/snippet}

<nav class="list" aria-label={t('developers.calls')} data-testid="api-calls">
	<a class="row" href={href('start')} aria-current={current === 'start' ? 'page' : undefined}>
		<span class="name">{t('developers.start')}</span>
		{@render chevron()}
	</a>
	{#each apiCallsFor(account.admin) as group (group.id)}
		<h2>
			{#if group.id === 'admin'}<Icon name="protected" />{/if}
			{t(`developers.group.${group.id}`)}
		</h2>
		{#each group.calls as call (call.id)}
			<a
				class="row"
				href={href(call.id)}
				aria-current={current === call.id ? 'page' : undefined}
				{@attach current === call.id ? inView : undefined}
			>
				<MethodName method={call.method} />
				<span class="name">{call.name}</span>
				{@render chevron()}
			</a>
		{/each}
	{/each}
</nav>

<style>
	.list {
		display: grid;
	}
	h2 {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		margin: var(--space-3) 0 var(--space-1);
		padding-inline: var(--space-2);
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap-target);
		padding-inline: var(--space-2);
		border-bottom: var(--card-border);
		border-inline-start: calc(0.2 * var(--u)) solid transparent;
		color: inherit;
		text-decoration: none;
	}
	.row[aria-current] {
		border-inline-start-color: var(--heading);
		background: var(--surface-selected);
		color: var(--heading);
		font-weight: 700;
	}
	.name {
		flex: 1;
		min-width: 0;
	}
	.chevron {
		display: inline-flex;
		color: var(--on-surface-muted);
	}
</style>
