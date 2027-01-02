<script lang="ts">
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import type { Webhook } from '#lib/core/protocol/account/webhooks.ts';

	// One webhook at a glance, laid out as a key's card is (KeyCard.svelte).
	interface Props {
		hook: Webhook;
		busy: boolean;
		onEdit: () => void;
		onDelete: () => void;
		onSwitch: (on: boolean) => void;
	}
	let { hook, busy, onEdit, onDelete, onSwitch }: Props = $props();

	const last = $derived.by(() => {
		if (!hook.last) return t('webhooks.notYet');
		const when = intl.date(hook.last.at, { dateStyle: 'medium', timeStyle: 'short' });
		if (hook.stopped) return t(`webhooks.stopped.${hook.stopped}`, { when });
		return t(hook.last.arrived ? 'webhooks.arrived' : 'webhooks.failed', { when });
	});
</script>

<article class="card" data-testid="webhook-card">
	<header>
		<div class="title">
			<h3>{hook.name}</h3>
			<code>{hook.address}</code>
		</div>
		<div class="actions">
			<IconButton icon="edit" label={t('webhooks.edit', { name: hook.name })} onclick={onEdit} />
			<DeleteButton label={t('webhooks.delete', { name: hook.name })} onclick={onDelete} />
		</div>
	</header>
	<Toggle label={t('webhooks.on')} checked={hook.on} disabled={busy} onChange={onSwitch} />
	<dl>
		<dt>{t('webhooks.tells')}</dt>
		<dd>{hook.events.map((event) => t(`webhooks.event.${event}`)).join(' · ')}</dd>
		<dt>{t('webhooks.lastSent')}</dt>
		<dd>{last}</dd>
	</dl>
</article>

<style>
	.card {
		display: grid;
		align-content: start;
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
		font-size: 1.1rem;
		overflow-wrap: anywhere;
	}
	code {
		color: var(--on-surface-muted);
		background: none;
		padding: 0;
		overflow-wrap: anywhere;
	}
	.actions {
		display: flex;
		gap: var(--space-1);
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
	}
</style>
