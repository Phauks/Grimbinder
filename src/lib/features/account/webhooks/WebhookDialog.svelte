<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { KEY_NAME_MAX } from '#lib/core/protocol/account/account-keys.ts';
	import {
		MAX_WEBHOOK_ADDRESS,
		readWebhook,
		readWebhookAddress,
		WEBHOOK_EVENT_GROUPS,
		type CreateWebhookResponse,
		type Webhook,
		type WebhookEvent
	} from '#lib/core/protocol/account/webhooks.ts';
	import { accountApi } from '../account-api.ts';
	import { withIdentity } from '../identity.svelte.ts';

	interface Props {
		open: boolean;
		/** The webhook to edit; a new one when undefined. */
		editing?: Webhook;
		onMade: (made: CreateWebhookResponse) => void;
		onSaved: (info: Webhook) => void;
	}
	let { open = $bindable(false), editing, onMade, onSaved }: Props = $props();

	let name = $state('');
	let address = $state('');
	const events = new SvelteSet<WebhookEvent>();
	let busy = $state(false);

	// Each opening starts from the webhook being edited, or from nothing.
	$effect(() => {
		if (!open) return;
		name = editing?.name ?? '';
		address = editing?.address ?? '';
		events.clear();
		for (const event of editing?.events ?? []) events.add(event);
	});

	const request = $derived(readWebhook({ name, address, events: [...events] }));

	async function save() {
		if (!request || busy) return;
		busy = true;
		const asked = request;
		const id = editing?.id;
		try {
			if (id) onSaved(await withIdentity(() => accountApi.updateWebhook(id, asked)));
			else onMade(await withIdentity(() => accountApi.createWebhook(asked)));
			open = false;
		} catch (e) {
			toast((e as Error).message);
		} finally {
			busy = false;
		}
	}
</script>

<Dialog bind:open title={editing ? t('webhooks.edit', { name: editing.name }) : t('webhooks.new')}>
	<TextField plain label={t('webhooks.name')} bind:value={name} maxlength={KEY_NAME_MAX} />
	<TextField
		plain
		type="url"
		label={t('webhooks.address')}
		bind:value={address}
		maxlength={MAX_WEBHOOK_ADDRESS}
		placeholder="https://"
		invalid={address.trim() !== '' && !readWebhookAddress(address)}
	/>
	{#each WEBHOOK_EVENT_GROUPS as group (group.id)}
		<section>
			<h3>{t(`webhooks.group.${group.id}`)}</h3>
			{#each group.events as event (event)}
				<Toggle
					label={t(`webhooks.event.${event}`)}
					checked={events.has(event)}
					onChange={(on) => (on ? events.add(event) : events.delete(event))}
				/>
			{/each}
		</section>
	{/each}
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={save}
			confirmLabel={t('webhooks.check')}
			disabled={!request || busy}
		/>
	{/snippet}
</Dialog>

<style>
	section {
		display: grid;
		gap: var(--space-1);
		margin-top: var(--space-3);
		padding-top: var(--space-2);
		border-top: 1px solid var(--border); /* px-ok: hairline */
	}
	h3 {
		margin: 0;
		font-size: 1rem;
	}
</style>
