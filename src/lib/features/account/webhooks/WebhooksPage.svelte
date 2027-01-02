<script lang="ts">
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Page from '#lib/ui/layout/Page.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ConfirmDialog from '#lib/ui/primitives/ConfirmDialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { copyText } from '#lib/ui/clipboard.ts';
	import type { CreateWebhookResponse, Webhook } from '#lib/core/protocol/account/webhooks.ts';
	import { account } from '../account.svelte.ts';
	import { accountApi } from '../account-api.ts';
	import SignInNeeded from '../SignInNeeded.svelte';
	import WebhookCard from './WebhookCard.svelte';
	import WebhookDialog from './WebhookDialog.svelte';

	// An account's webhooks (Trevor, 2027-01-01, "All three"), on a page of their own ("B: Their own page").

	let hooks = $state.raw<Webhook[] | undefined>(undefined);
	let loadError = $state('');
	let dialogOpen = $state(false);
	let editing = $state.raw<Webhook | undefined>(undefined);
	let made = $state.raw<CreateWebhookResponse | undefined>(undefined);
	let deleting = $state.raw<Webhook | undefined>(undefined);
	let busy = $state('');

	const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

	async function load(): Promise<void> {
		try {
			hooks = await accountApi.webhooks();
			loadError = '';
		} catch (e) {
			loadError = said(e);
		}
	}
	$effect(() => {
		if (account.status === 'signed-in') void load();
		else hooks = undefined;
	});

	const put = (info: Webhook) =>
		(hooks = hooks?.map((hook) => (hook.id === info.id ? info : hook)));

	function openDialog(hook?: Webhook) {
		editing = hook;
		dialogOpen = true;
	}

	async function turn(hook: Webhook, on: boolean) {
		busy = hook.id;
		try {
			put(await accountApi.switchWebhook(hook.id, on));
		} catch (e) {
			// A copy of it, so its switch goes back to how it is.
			put({ ...hook });
			toast(said(e));
		} finally {
			busy = '';
		}
	}

	async function remove(hook: Webhook) {
		try {
			await accountApi.deleteWebhook(hook.id);
			hooks = hooks?.filter(({ id }) => id !== hook.id);
		} catch (e) {
			toast(said(e));
		}
	}
</script>

<Page crumbs={[{ label: t('api-keys.account'), href: resolve('/account'), wayBack: true }]}>
	{#snippet actions()}
		<IconButton icon="api" label={t('developers.title')} href={resolve('/developer-api')} />
		<IconButton
			icon="add"
			label={t('webhooks.new')}
			disabled={account.status !== 'signed-in' || !hooks}
			onclick={() => openDialog()}
		/>
	{/snippet}
	{#if account.status === 'signed-out'}<SignInNeeded reason={t('webhooks.signedOut')} />
	{:else if loadError}
		<p class="muted">{loadError}</p>
	{:else if !hooks}
		<p class="muted">{t('api-keys.loading')}</p>
	{:else if hooks.length === 0}
		<NoneState testid="no-webhooks" icon="api" text={t('none.webhooks')} />
	{:else}
		<div class="cards">
			{#each hooks as hook (hook.id)}
				<WebhookCard
					{hook}
					busy={busy === hook.id}
					onEdit={() => openDialog(hook)}
					onDelete={() => (deleting = hook)}
					onSwitch={(on) => void turn(hook, on)}
				/>
			{/each}
		</div>
	{/if}
</Page>

<WebhookDialog
	bind:open={dialogOpen}
	{editing}
	onMade={(response) => {
		hooks = [...(hooks ?? []), response.info];
		made = response;
	}}
	onSaved={put}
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
	<p>{t('webhooks.secretOnce')}</p>
	<div class="secret">
		<code data-testid="made-secret">{made?.secret}</code>
		<IconButton
			icon="copy"
			label={t('webhooks.copySecret')}
			onclick={() => made && void copyText(made.secret, { failed: [t('webhooks.copyFailed')] })}
		/>
	</div>
	{#snippet actions()}
		<ModalActions onConfirm={() => (made = undefined)} confirmLabel={t('webhooks.done')} />
	{/snippet}
</Dialog>

<ConfirmDialog
	open={deleting !== undefined}
	danger
	title={t('webhooks.deleteTitle', { name: deleting?.name ?? '' })}
	description={t('webhooks.deleteText')}
	onConfirm={() => {
		const hook = deleting;
		deleting = undefined;
		if (hook) void remove(hook);
	}}
	onCancel={() => (deleting = undefined)}
/>

<style>
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(var(--u) * 38)), 1fr));
		gap: var(--space-3);
		max-width: calc(var(--u) * 80);
	}
	.muted {
		color: var(--on-surface-muted);
	}
	.secret {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-top: var(--space-2);
	}
	.secret code {
		flex: 1;
		overflow-wrap: anywhere;
		padding: var(--space-2);
		border-radius: var(--radius-sm);
		background: var(--surface-raised);
	}
</style>
