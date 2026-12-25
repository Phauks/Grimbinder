<script lang="ts">
	import { versionLabel } from '#lib/core/workshop/workshop-version.ts';
	import { resolve } from '$app/paths';
	import { onMount, untrack } from 'svelte';
	import { account } from '#lib/features/account/account.svelte.ts';
	import { errorMessage } from '#lib/features/errors/app-error.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import WaitingRows from '#lib/ui/layout/WaitingRows.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import FollowedItems from './FollowedItems.svelte';
	import { followed } from './workshop-followed.svelte.ts';
	import { isKept, setKept } from './workshop-library.svelte.ts';
	import { kindIcon } from './workshop-text.ts';
	import { updates, type UpdateRow } from './workshop-updates.svelte.ts';

	/**
	 * Updates (Trevor, 2026-12-18, menu option A): each Library item with a newer version, its
	 * notes, and whether it follows Latest or is kept at its version (version locking).
	 */
	onMount(() => void updates.load());
	// Once more when you sign in or out; what the load itself reads and sets doesn't count.
	$effect(() => {
		if (account.status !== 'checking') untrack(() => void followed.load());
	});

	const onLatest = $derived(updates.rows.filter((row) => !isKept(row.id)));

	async function update(row: UpdateRow): Promise<boolean> {
		try {
			await updates.update(row.id);
			return true;
		} catch (e) {
			toast(t('workshop.downloadFailed'), errorMessage(e));
			return false;
		}
	}

	async function updateOne(row: UpdateRow) {
		if (await update(row)) toast(t('workshop.updates.updated', { name: row.name }));
	}

	/** Every item on Latest, one at a time, so what they share is added once. */
	async function updateAll() {
		for (const row of onLatest) if (!(await update(row))) return;
		toast(t('workshop.downloaded'));
	}
</script>

<Page title={t('workshop.updates.title')}>
	{#snippet actions()}
		<IconButton
			icon="refresh"
			label={t('workshop.updates.check')}
			disabled={updates.status === 'loading' || followed.status === 'loading'}
			onclick={() => {
				void updates.load();
				void followed.load();
			}}
		/>
	{/snippet}
	{#snippet toolbar()}
		<Button
			icon="download"
			disabled={onLatest.length === 0 || updates.busy.size > 0}
			onclick={updateAll}
		>
			{t('workshop.updates.all')}
		</Button>
	{/snippet}

	<PageSection title={t('workshop.updates.library')}>
		{#if updates.status === 'failed'}
			<p class="muted" role="alert">{t('workshop.updates.failed')}: {updates.error}</p>
		{:else if updates.status !== 'ready'}
			<WaitingRows label={t('workshop.loading')} />
		{:else if updates.rows.length === 0}
			<NoneState icon="refresh" text={t('none.updates')} />
		{:else}
			<ul class="rows" data-testid="workshop-updates">
				{#each updates.rows as row (row.id)}
					{@const kept = isKept(row.id)}
					<li class="row">
						<span class="icon"><Icon name={kindIcon(row.kind)} /></span>
						<a class="what" href={resolve('/workshop/[id]', { id: row.id })}>
							<span class="name">{row.name}</span>
							<span class="muted">
								{t(`workshop.kind.${row.kind}`)} · {t('workshop.updates.line', {
									have: versionLabel(row.have),
									newest: versionLabel(row.newest)
								})}{row.notes ? ` · ${row.notes}` : ''}
							</span>
						</a>
						<span class="controls">
							<Select
								label={t('workshop.updates.version')}
								hideLabel
								value={kept ? 'kept' : 'latest'}
								options={[
									{ value: 'latest', label: t('workshop.updates.latest') },
									{
										value: 'kept',
										label: t('workshop.updates.keep', { version: versionLabel(row.have) })
									}
								]}
								onChange={(value) => setKept(row.id, value === 'kept')}
							/>
							<Button
								variant="quiet"
								disabled={kept || updates.busy.has(row.id)}
								onclick={() => updateOne(row)}
							>
								{t('workshop.updates.update')}
							</Button>
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	</PageSection>
	<FollowedItems />
</Page>

<style>
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		min-height: var(--tap-target);
		padding-block: var(--space-2);
		border-bottom: var(--card-border);
	}
	.icon {
		font-size: 1.4em;
		color: var(--heading);
	}
	.what {
		color: inherit;
		text-decoration: none;
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: calc(1.3 * var(--line-spacing));
	}
	.name {
		color: var(--heading);
		letter-spacing: 0.04em;
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.9em;
	}
	.what .muted {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.controls {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	/* Phones: the choice and Update go under the name, so the notes keep their width. */
	@media (max-width: 40rem) {
		.controls {
			grid-column: 2 / -1;
		}
	}
</style>
