<script lang="ts">
	import { discordLink } from '#lib/core/sync/call-link.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * Where the room talks (Trevor, 2026-12-22, picked "Call on Discord"): in the app, or on
	 * Discord with a link every phone gets as one button (CallControls). For whoever holds the
	 * call's switches; it says what the app then has none of.
	 */
	interface Props {
		call: VoiceCall;
		open: boolean;
	}
	let { call, open = $bindable() }: Props = $props();

	type Place = 'app' | 'discord';
	let where = $state<Place>('app');
	let typed = $state('');
	$effect(() => {
		if (!open) return;
		// As the room has it each time this opens; the link typed last stays for a change of mind.
		where = call.discord ? 'discord' : 'app';
		if (call.discord) typed = call.discord;
	});
	const link = $derived(discordLink(typed));
	const away = $derived(where === 'discord');

	function save(): void {
		call.control(away && link ? { type: 'voice-discord', link } : { type: 'voice-discord' });
		open = false;
	}
</script>

<Dialog bind:open title={t('voice.call.title')}>
	<div class="form" data-testid="call-place">
		<Select
			label={t('voice.discord.where')}
			value={where}
			options={[
				{ value: 'app', label: t('voice.discord.here') },
				{ value: 'discord', label: t('voice.discord.there') }
			]}
			onChange={(value) => (where = value as Place)}
			testid="call-where"
		/>
		<TextField
			label={t('voice.discord.link')}
			type="url"
			inputmode="url"
			bind:value={typed}
			disabled={!away}
			invalid={away && !!typed.trim() && !link}
			testid="call-link"
		/>
		<p class="note">
			{away && typed.trim() && !link ? t('voice.discord.bad') : t('voice.discord.note')}
		</p>
	</div>
	{#snippet actions()}
		<ModalActions
			onCancel={() => (open = false)}
			onConfirm={save}
			disabled={away && !link}
			confirmLabel={t('common.save')}
			confirmIcon="save"
		/>
	{/snippet}
</Dialog>

<style>
	.form {
		display: grid;
		gap: var(--space-4);
	}
	/* Two lines kept, so a link's problem in its place moves nothing. */
	.note {
		min-block-size: 2.8em;
		margin: 0;
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
</style>
