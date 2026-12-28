<script lang="ts">
	import type { GivenRole } from '#lib/core/protocol/admin/team-protocol.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';

	/** What a role may do. The same rows for both, so choosing the other moves nothing. */
	let { role }: { role: GivenRole } = $props();

	/** The words for a right, or none where a moderator has none of it. */
	const RIGHTS = [
		{ name: 'team.may.reports', moderator: 'team.may.most', admin: 'team.may.all' },
		{ name: 'team.may.hide', moderator: 'team.may.yes', admin: 'team.may.yes' },
		{ name: 'team.may.suspend', moderator: 'team.may.days', admin: 'team.may.any' },
		{ name: 'team.may.see', admin: 'team.may.yes' },
		{ name: 'team.may.pro', admin: 'team.may.yes' },
		{ name: 'team.may.delete', admin: 'team.may.yes' },
		{ name: 'team.may.restore', admin: 'team.may.yes' },
		{ name: 'team.may.choose', admin: 'team.may.yes' }
	] as const;
</script>

<dl data-testid="team-rights">
	{#each RIGHTS as right (right.name)}
		{@const has = role in right ? right[role as 'admin'] : undefined}
		<div class:no={!has}>
			<dt>{t(right.name)}</dt>
			<dd>{t(has ?? 'team.may.no')}</dd>
		</div>
	{/each}
</dl>

<style>
	dl {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
		column-gap: var(--space-5);
		margin: 0;
	}
	div {
		display: flex;
		justify-content: space-between;
		gap: var(--space-3);
		padding-block: var(--space-2);
		border-bottom: var(--card-border);
	}
	dd {
		margin: 0;
		color: var(--heading);
		white-space: nowrap;
	}
	.no dt,
	.no dd {
		color: var(--on-surface-muted);
	}
</style>
