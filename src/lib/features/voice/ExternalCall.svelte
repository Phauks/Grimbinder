<script lang="ts">
	import { discordLink } from '#lib/core/sync/call-link.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * The room talks outside the app (Trevor, 2026-12-22, picked "Call on Discord"), with a link
	 * that every device gets as one button (CallControls), or none (Trevor, 2027-01-02: "adding a
	 * link could be useful, but should not be necessary"). Moving there warns first that it closes
	 * everyone's voice and video in the app (Trevor, 2026-12-31); changing the link doesn't.
	 */
	interface Props {
		call: VoiceCall;
		open: boolean;
	}
	let { call, open = $bindable() }: Props = $props();

	/** The link typed last stays for a change of mind. */
	let typed = $state('');
	$effect(() => {
		if (open && call.discord) typed = call.discord;
	});
	const link = $derived(discordLink(typed));
	const bad = $derived(!!typed.trim() && !link);

	function save(): void {
		if (bad) return;
		call.control({ type: 'voice-discord', external: true, ...(link && { link }) });
		open = false;
	}
</script>

<Dialog bind:open title={t('voice.discord.title')}>
	<div class="form" data-testid="call-discord-form">
		<TextField
			label={t('voice.discord.link')}
			type="url"
			inputmode="url"
			bind:value={typed}
			invalid={bad}
			testid="call-link"
		/>
		<p class="note">{t(bad ? 'voice.discord.bad' : 'voice.discord.note')}</p>
		{#if !call.external}<p class="closes" data-testid="call-closes">
				<Icon name="warning" />{t('voice.discord.closes')}
			</p>{/if}
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={save}
			disabled={bad}
			confirmLabel={call.external ? t('common.save') : undefined}
			confirmIcon={call.external ? 'save' : undefined}
		/>
	{/snippet}
</Dialog>

<style>
	.form {
		display: grid;
		gap: var(--space-4);
	}
	.closes {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
	}
	/* Two lines kept, so a link's problem in its place moves nothing. */
	.note {
		min-block-size: 2.8em;
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>
