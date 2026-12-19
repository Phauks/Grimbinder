<script lang="ts">
	import { resolve } from '$app/paths';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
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
						? t('apiKeys.summaryAll')
						: intl.list(parts.map((part) => partName(area, part).toLocaleLowerCase()));
				const what = [
					...(read.length > 0 ? [t('apiKeys.summaryRead', { parts: said(read) })] : []),
					...(write.length > 0 ? [t('apiKeys.summaryWrite', { parts: said(write) })] : []),
					...(area === 'workshop' && key.items
						? [t('apiKeys.summaryItems', { count: key.items.length })]
						: [])
				];
				return `${areaName(area)}: ${what.join('; ')}`;
			})
			.join(' · ');
	}
	const expires = (key: AccountKey) =>
		key.expiresAt === null ? t('apiKeys.never') : intl.date(key.expiresAt);
	const lastUsed = (key: AccountKey) =>
		key.lastUsedAt === null
			? t('apiKeys.never')
			: intl.date(key.lastUsedAt, { dateStyle: 'medium', timeStyle: 'short' });
	const rowLine = (key: AccountKey) =>
		[
			shortKey(key),
			access(key),
			key.expiresAt === null
				? t('apiKeys.neverExpires')
				: t('apiKeys.expiresOn', { date: expires(key) }),
			key.lastUsedAt === null
				? t('apiKeys.neverUsed')
				: t('apiKeys.lastUsed', { date: lastUsed(key) })
		].join(' · ');
</script>

<Page title={t('apiKeys.title')}>
	{#snippet subtitle()}
		<span class="crumbs"
			><a href={resolve('/account')} data-way-back>{t('apiKeys.account')}</a>
			<span aria-hidden="true">›</span>
			{t('apiKeys.title')}</span
		>
	{/snippet}
	{#snippet actions()}
		<IconButton
			icon="add"
			label={t('apiKeys.new')}
			disabled={account.status !== 'signed-in' || !keys}
			onclick={openNew}
		/>
	{/snippet}
	<div class="page">
		<PageSection title={t('apiKeys.keys')} card>
			{#if account.status === 'signed-out'}
				<SettingRow label={t('apiKeys.title')} description={t('apiKeys.cardLine')}>
					{#snippet control()}<Button variant="quiet" href={resolve('/account')}
							>{t('apiKeys.signIn')}</Button
						>{/snippet}
				</SettingRow>
			{:else if loadError}
				<p class="muted">{loadError}</p>
			{:else if !keys}
				<p class="muted">{t('apiKeys.loading')}</p>
			{:else if keys.length === 0}
				<NoneState testid="no-keys" />
			{:else}
				<table class="keys wide" data-testid="keys-table">
					<thead>
						<tr>
							<th scope="col">{t('apiKeys.colName')}</th>
							<th scope="col">{t('apiKeys.colKey')}</th>
							<th scope="col">{t('apiKeys.colAccess')}</th>
							<th scope="col">{t('apiKeys.colExpires')}</th>
							<th scope="col">{t('apiKeys.colLastUsed')}</th>
							<th scope="col"><span class="sr">{t('apiKeys.colActions')}</span></th>
						</tr>
					</thead>
					<tbody>
						{#each keys as key (key.id)}
							<tr>
								<th scope="row">{key.name}</th>
								<td><code class="id">{shortKey(key)}</code></td>
								<td class="what">{access(key)}</td>
								<td>{expires(key)}</td>
								<td>{lastUsed(key)}</td>
								<td>
									<div class="row-actions">
										<IconButton
											icon="edit"
											label={t('apiKeys.edit', { name: key.name })}
											onclick={() => openEdit(key)}
										/>
										<Button
											variant="quiet"
											icon="remove"
											aria-label={t('apiKeys.revokeKey', { name: key.name })}
											onclick={() => (revoking = key)}>{t('apiKeys.revoke')}</Button
										>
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
										label={t('apiKeys.edit', { name: key.name })}
										onclick={() => openEdit(key)}
									/>
									<Button
										variant="quiet"
										icon="remove"
										aria-label={t('apiKeys.revokeKey', { name: key.name })}
										onclick={() => (revoking = key)}>{t('apiKeys.revoke')}</Button
									>
								</div>
							{/snippet}
						</SettingRow>
					{/each}
				</div>
			{/if}
		</PageSection>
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
	<p>{t('apiKeys.shownOnce')}</p>
	<div class="key">
		<code data-testid="made-key">{made?.key}</code>
		<IconButton
			icon="copy"
			label={t('apiKeys.copy')}
			onclick={() => made && void copyText(made.key, { failed: [t('apiKeys.copyFailed')] })}
		/>
	</div>
	{#snippet actions()}
		<ModalActions onConfirm={() => (made = undefined)} confirmLabel={t('apiKeys.done')} />
	{/snippet}
</Dialog>

<ConfirmDialog
	open={revoking !== undefined}
	danger
	title={t('apiKeys.revokeTitle', { name: revoking?.name ?? '' })}
	description={t('apiKeys.revokeText')}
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
		border-top: 1px solid var(--border, rgba(255, 255, 255, 0.12)); /* px-ok: hairline */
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
		border-radius: var(--radius-sm, 0.5rem);
		background: var(--surface-2, rgba(255, 255, 255, 0.06));
	}
</style>
