<script lang="ts">
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import {
		isAdminKey,
		type AccountKey,
		type KeyArea,
		type KeyPart
	} from '#lib/core/protocol/account/account-keys.ts';
	import { summarise } from './key-grants.ts';
	import { areaName, partName } from './key-words.ts';

	// One key at a glance (Trevor, 2026-12-23: "easier to diagnose settings of"): what it may
	// read and write in each category, which items and addresses, when it works, when it was
	// last used.
	interface Props {
		key: AccountKey;
		onEdit: () => void;
		onRevoke: () => void;
	}
	let { key, onEdit, onRevoke }: Props = $props();

	const table = $derived(summarise(key.scopes));
	const said = (area: KeyArea, parts: 'all' | KeyPart[]) =>
		parts === 'all' ? t('api-keys.all') : intl.list(parts.map((part) => partName(area, part)));

	const active = $derived.by(() => {
		const from =
			key.startsAt !== null && key.startsAt > Date.now()
				? intl.date(key.startsAt)
				: t('api-keys.now');
		return key.expiresAt === null
			? t('api-keys.activeNever', { from })
			: t('api-keys.activeRange', { from, to: intl.date(key.expiresAt - 1) });
	});
</script>

<article class="card" data-testid="key-card">
	<header>
		<div class="title">
			<h3>{key.name}</h3>
			<code>key…{key.id}</code>
		</div>
		<div class="actions">
			<IconButton icon="edit" label={t('api-keys.edit', { name: key.name })} onclick={onEdit} />
			<DeleteButton label={t('api-keys.revokeKey', { name: key.name })} onclick={onRevoke} />
		</div>
	</header>
	<table class="grants">
		<thead>
			<tr>
				<th scope="col">{t('api-keys.colCategory')}</th>
				<th scope="col">{t('api-keys.read')}</th>
				<th scope="col">{t('api-keys.write')}</th>
			</tr>
		</thead>
		<tbody>
			{#each table as { area, read, write } (area)}
				<tr>
					<th scope="row">{areaName(area)}</th>
					<td>{said(area, read)}</td>
					<td>
						{#if write.length > 0}{said(area, write)}{:else}<NoneState inline />{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
	<dl>
		{#if !isAdminKey(key.scopes)}
			<dt>{t('api-keys.workshopItems')}</dt>
			<dd>
				{key.items
					? t('api-keys.summaryItems', { count: key.items.length })
					: t('api-keys.allItems')}
			</dd>
		{/if}
		<dt>{t('api-keys.addresses')}</dt>
		<dd>{key.addresses ? intl.list(key.addresses) : t('api-keys.anyAddressShort')}</dd>
		<dt>{t('api-keys.colActive')}</dt>
		<dd>{active}</dd>
		<dt>{t('api-keys.colLastUsed')}</dt>
		<dd>
			{key.lastUsedAt === null
				? t('api-keys.never')
				: intl.date(key.lastUsedAt, { dateStyle: 'medium', timeStyle: 'short' })}
		</dd>
	</dl>
</article>

<style>
	.card {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3);
		border: var(--card-border);
		border-radius: var(--radius-md);
		background: var(--surface-raised);
	}
	header {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.title {
		flex: 1;
		min-width: 0;
		display: grid;
	}
	h3 {
		margin: 0;
		color: var(--heading);
		font-size: 1.1rem;
		overflow-wrap: anywhere;
	}
	code {
		color: var(--on-surface-muted);
		background: none;
		padding: 0;
	}
	.actions {
		display: flex;
		gap: var(--space-1);
	}
	.grants {
		width: 100%;
		border-collapse: collapse;
	}
	.grants th,
	.grants td {
		padding: var(--space-1) var(--space-2);
		border-top: 1px solid var(--border); /* px-ok: hairline */
		text-align: left;
		vertical-align: top;
	}
	.grants thead th {
		border-top: 0;
		color: var(--on-surface-muted);
		font-weight: 600;
	}
	.grants tbody th {
		font-weight: 600;
	}
	.grants td,
	.grants thead th:not(:first-child) {
		width: 35%;
	}
	dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--space-1) var(--space-3);
		margin: 0;
	}
	dt {
		color: var(--on-surface-muted);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
</style>
