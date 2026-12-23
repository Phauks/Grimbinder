<script lang="ts">
	import { resolve } from '$app/paths';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import Panel from '#lib/ui/layout/Panel.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { copyText } from '#lib/ui/clipboard.ts';
	import { accountApi } from './account-api.ts';
	import { account } from './account.svelte.ts';
	import type { AccountKey, CreateKeyResponse, KeyPart } from './account-keys.ts';
	import { summarise } from './key-grants.ts';
	import KeyDialog from './KeyDialog.svelte';
	import { areaName, partName } from './key-words.ts';

	// API keys for apps, scripts and AI agents, on a page of their own (Trevor, 2026-12-19).

	let keys = $state.raw<AccountKey[] | undefined>(undefined);
	let loadError = $state('');
	let dialogOpen = $state(false);
	let editing = $state.raw<AccountKey | undefined>(undefined);
	let made = $state.raw<CreateKeyResponse | undefined>(undefined);
	let revoking = $state.raw<AccountKey | undefined>(undefined);

	async function load(): Promise<void> {
		try {
			keys = await accountApi.keys();
			loadError = '';
		} catch (e) {
			loadError = e instanceof Error ? e.message : String(e);
		}
	}

	$effect(() => {
		if (account.status === 'signed-in') void load();
		else keys = undefined;
	});

	function openNew() {
		editing = undefined;
		dialogOpen = true;
	}
	function openEdit(key: AccountKey) {
		editing = key;
		dialogOpen = true;
	}

	async function revoke(key: AccountKey) {
		try {
			await accountApi.revokeKey(key.id);
			keys = keys?.filter((k) => k.id !== key.id);
		} catch (e) {
			toast(e instanceof Error ? e.message : String(e));
		}
	}

	const shortKey = (key: AccountKey) => `key…${key.id}`;

	/** "Workshop: read items, versions; write all", for each category the key reaches. */
	function access(key: AccountKey): string {
		return summarise(key.scopes)
			.map(({ area, read, write }) => {
				const said = (parts: 'all' | KeyPart[]) =>
					parts === 'all'
						? t('api-keys.summaryAll')
						: intl.list(parts.map((part) => partName(area, part).toLocaleLowerCase()));
				const what = [
					...(read.length > 0 ? [t('api-keys.summaryRead', { parts: said(read) })] : []),
					...(write.length > 0 ? [t('api-keys.summaryWrite', { parts: said(write) })] : []),
					...(area === 'workshop' && key.items
						? [t('api-keys.summaryItems', { count: key.items.length })]
						: [])
				];
				return `${areaName(area)}: ${what.join('; ')}`;
			})
			.concat(key.addresses ? [t('api-keys.onlyFromList', { list: intl.list(key.addresses) })] : [])
			.join(' · ');
	}
	/** "Now to Apr 4, 2027": from its first day (or now, once started) through its last. */
	function active(key: AccountKey): string {
		const from =
			key.startsAt !== null && key.startsAt > Date.now()
				? intl.date(key.startsAt)
				: t('api-keys.now');
		return key.expiresAt === null
			? t('api-keys.activeNever', { from })
			: t('api-keys.activeRange', { from, to: intl.date(key.expiresAt - 1) });
	}
	const lastUsed = (key: AccountKey) =>
		key.lastUsedAt === null
			? t('api-keys.never')
			: intl.date(key.lastUsedAt, { dateStyle: 'medium', timeStyle: 'short' });
	const rowLine = (key: AccountKey) =>
		[
			shortKey(key),
			access(key),
			active(key),
			key.lastUsedAt === null
				? t('api-keys.neverUsed')
				: t('api-keys.lastUsed', { date: lastUsed(key) })
		].join(' · ');
</script>

<Page title={t('api-keys.title')}>
	{#snippet subtitle()}
		<span class="crumbs"
			><a href={resolve('/account')} data-way-back>{t('api-keys.account')}</a>
			<span aria-hidden="true">›</span>
			{t('api-keys.title')}</span
		>
	{/snippet}
	{#snippet actions()}
		<IconButton
			icon="add"
			label={t('api-keys.new')}
			disabled={account.status !== 'signed-in' || !keys}
			onclick={openNew}
		/>
	{/snippet}
	<div class="page">
		<Panel first>
			<PageSection title={t('api-keys.keys')} card>
				{#if account.status === 'signed-out'}
					<SettingRow label={t('api-keys.title')} description={t('api-keys.cardLine')}>
						{#snippet control()}<Button variant="quiet" href={resolve('/account')}
								>{t('api-keys.signIn')}</Button
							>{/snippet}
					</SettingRow>
				{:else if loadError}
					<p class="muted">{loadError}</p>
				{:else if !keys}
					<p class="muted">{t('api-keys.loading')}</p>
				{:else if keys.length === 0}
					<NoneState testid="no-keys" />
				{:else}
					<table class="keys wide" data-testid="keys-table">
						<thead>
							<tr>
								<th scope="col">{t('api-keys.colName')}</th>
								<th scope="col">{t('api-keys.colKey')}</th>
								<th scope="col">{t('api-keys.colAccess')}</th>
								<th scope="col">{t('api-keys.colActive')}</th>
								<th scope="col">{t('api-keys.colLastUsed')}</th>
								<th scope="col"><span class="sr">{t('api-keys.colActions')}</span></th>
							</tr>
						</thead>
						<tbody>
							{#each keys as key (key.id)}
								<tr>
									<th scope="row">{key.name}</th>
									<td><code class="id">{shortKey(key)}</code></td>
									<td class="what">{access(key)}</td>
									<td>{active(key)}</td>
									<td>{lastUsed(key)}</td>
									<td>
										<div class="row-actions">
											<IconButton
												icon="edit"
												label={t('api-keys.edit', { name: key.name })}
												onclick={() => openEdit(key)}
											/>
											<DeleteButton
												label={t('api-keys.revokeKey', { name: key.name })}
												onclick={() => (revoking = key)}
											/>
										</div>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
					<div class="rows narrow" data-testid="keys-rows">
						{#each keys as key (key.id)}
							<SettingRow label={key.name} description={rowLine(key)}>
								{#snippet control()}
									<div class="row-actions">
										<IconButton
											icon="edit"
											label={t('api-keys.edit', { name: key.name })}
											onclick={() => openEdit(key)}
										/>
										<DeleteButton
											label={t('api-keys.revokeKey', { name: key.name })}
											onclick={() => (revoking = key)}
										/>
									</div>
								{/snippet}
							</SettingRow>
						{/each}
					</div>
				{/if}
			</PageSection>
		</Panel>
	</div>
</Page>

<KeyDialog
	bind:open={dialogOpen}
	{editing}
	onMade={(response) => {
		keys = [...(keys ?? []), response.info];
		made = response;
	}}
	onSaved={(info) => (keys = keys?.map((k) => (k.id === info.id ? info : k)))}
/>

<Dialog
	bind:open={
		() => made !== undefined,
		(open) => {
			if (!open) made = undefined;
		}
	}
	title={made?.info.name ?? ''}
>
	<p>{t('api-keys.shownOnce')}</p>
	<div class="key">
		<code data-testid="made-key">{made?.key}</code>
		<IconButton
			icon="copy"
			label={t('api-keys.copy')}
			onclick={() => made && void copyText(made.key, { failed: [t('api-keys.copyFailed')] })}
		/>
	</div>
	{#snippet actions()}
		<ModalActions onConfirm={() => (made = undefined)} confirmLabel={t('api-keys.done')} />
	{/snippet}
</Dialog>

<ConfirmDialog
	open={revoking !== undefined}
	danger
	title={t('api-keys.revokeTitle', { name: revoking?.name ?? '' })}
	description={t('api-keys.revokeText')}
	onConfirm={() => {
		const key = revoking;
		revoking = undefined;
		if (key) void revoke(key);
	}}
	onCancel={() => (revoking = undefined)}
/>

<style>
	.page {
		display: grid;
		gap: var(--space-3);
		max-width: calc(var(--u) * 80);
	}
	.crumbs a {
		color: inherit;
	}
	.keys {
		width: 100%;
		border-collapse: collapse;
	}
	.keys th,
	.keys td {
		padding: var(--space-2);
		border-top: 1px solid var(--border); /* px-ok: hairline */
		text-align: left;
		white-space: nowrap;
	}
	.keys td.what {
		white-space: normal;
	}
	.keys thead th {
		border-top: 0;
		color: var(--on-surface-muted);
		font-weight: 600;
	}
	.keys tbody th {
		color: var(--heading);
	}
	.keys td:last-child {
		width: 1%;
	}
	.id {
		padding: 0;
		background: none;
	}
	.narrow {
		display: none;
	}
	@media (max-width: 48rem) {
		.wide {
			display: none;
		}
		.narrow {
			display: block;
		}
	}
	.sr {
		position: absolute;
		width: 1px; /* px-ok: visually hidden */
		height: 1px; /* px-ok: visually hidden */
		overflow: hidden;
		clip-path: inset(50%);
	}
	.row-actions {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}
	.muted {
		color: var(--on-surface-muted);
	}
	.key {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-top: var(--space-2);
	}
	.key code {
		flex: 1;
		overflow-wrap: anywhere;
		padding: var(--space-2);
		border-radius: var(--radius-sm);
		background: var(--surface-raised);
	}
</style>
