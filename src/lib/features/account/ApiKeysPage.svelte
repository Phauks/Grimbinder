<script lang="ts">
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import PageSection from '#lib/ui/layout/PageSection.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { copyText } from '#lib/ui/clipboard.ts';
	import { accountApi } from './account-api.ts';
	import { account } from './account.svelte.ts';
	import {
		isAdminKey,
		scopesAllow,
		type AccountKey,
		type CreateKeyResponse
	} from '#lib/core/protocol/account/account-keys.ts';
	import KeyDialog from './KeyDialog.svelte';
	import KeyCard from './KeyCard.svelte';
	import SignInNeeded from './SignInNeeded.svelte';

	// API keys for apps, scripts and AI agents, on a page of their own (Trevor, 2026-12-19).

	let keys = $state.raw<AccountKey[] | undefined>(undefined);
	let loadError = $state('');
	let dialogOpen = $state(false);
	let editing = $state.raw<AccountKey | undefined>(undefined);
	let forAdmin = $state(false);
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

	const own = $derived(keys?.filter((key) => !isAdminKey(key.scopes)));
	const adminKeys = $derived(keys?.filter((key) => isAdminKey(key.scopes)));

	function openNew(admin: boolean) {
		forAdmin = admin;
		editing = undefined;
		dialogOpen = true;
	}
	function openEdit(key: AccountKey) {
		forAdmin = isAdminKey(key.scopes);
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
		<IconButton icon="api" label={t('developers.title')} href={resolve('/developers')} inApp />
		{#if !account.admin}{@render newKey()}{/if}
	{/snippet}
	{#if account.status === 'signed-out'}<SignInNeeded reason={t('api-keys.signedOut')} />{/if}
	<div class="page" hidden={account.status === 'signed-out'}>
		<PageSection
			title={account.user?.username
				? t('api-keys.keysOn', { name: account.user.username })
				: t('api-keys.keys')}
		>
			{#snippet aside()}{#if account.admin}{@render newKey()}{/if}{/snippet}
			{@render cards(own)}
		</PageSection>
		{#if account.admin || adminKeys?.length}
			<PageSection title={t('api-keys.adminKeys')}>
				{#snippet aside()}
					<IconButton
						icon="add"
						label={t('api-keys.newAdmin')}
						disabled={!keys || !account.admin}
						onclick={() => openNew(true)}
					/>
				{/snippet}
				{@render cards(adminKeys)}
			</PageSection>
		{/if}
	</div>
</Page>

{#snippet newKey()}
	<IconButton
		icon="add"
		label={t('api-keys.new')}
		disabled={account.status !== 'signed-in' || !keys}
		onclick={() => openNew(false)}
	/>
{/snippet}

{#snippet cards(list: AccountKey[] | undefined)}
	{#if loadError}
		<p class="muted">{loadError}</p>
	{:else if !list}
		<p class="muted">{t('api-keys.loading')}</p>
	{:else if list.length === 0}
		<NoneState testid="no-keys" icon="lock" text={t('none.keys')} />
	{:else}
		<div class="cards">
			{#each list as key (key.id)}
				<KeyCard {key} onEdit={() => openEdit(key)} onRevoke={() => (revoking = key)} />
			{/each}
		</div>
	{/if}
{/snippet}

<KeyDialog
	bind:open={dialogOpen}
	{editing}
	admin={forAdmin}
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
	{#if made && isAdminKey(made.info.scopes)}
		<p>{t('api-keys.noSecondStep')}</p>
		{#if scopesAllow(made.info.scopes, 'admin.feedback:read')}
			<p>{t('api-keys.feedbackWords')}</p>
		{/if}
	{/if}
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
	.page:not([hidden]) {
		display: grid;
		gap: var(--space-3);
		max-width: calc(var(--u) * 80);
	}
	.crumbs a {
		color: inherit;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(var(--u) * 38)), 1fr));
		gap: var(--space-3);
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
