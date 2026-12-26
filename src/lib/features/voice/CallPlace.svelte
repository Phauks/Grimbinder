<script lang="ts">
	import { untrack } from 'svelte';
	import { discordLink } from '#lib/core/sync/call-link.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import {
		appCarries,
		downloadProgram,
		programHere,
		stopCarrying,
		thisSystem
	} from '#lib/features/call-host/program-here.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import HostHere from './HostHere.svelte';
	import { thisPlatform } from './call-media.ts';
	import type { VoiceCall } from './voice-call.svelte.ts';

	/**
	 * Where the room talks (Trevor, 2026-12-22, picked "Call on Discord"): in the app, or on
	 * Discord with a link every phone gets as one button (CallControls). For whoever holds the
	 * call's switches; it says what the app then has none of. In the app, our servers carry the
	 * call, or a program on their own computer does (HostHere).
	 */
	interface Props {
		call: VoiceCall;
		open: boolean;
	}
	let { call, open = $bindable() }: Props = $props();

	type Place = 'app' | 'mine' | 'discord';
	/** What the person chose since this opened; until then, where the room has it. */
	let picked = $state<Place>();
	const where = $derived<Place>(
		picked ?? (call.discord ? 'discord' : programHere.now.on ? 'mine' : 'app')
	);
	let typed = $state('');
	$effect(() => {
		if (!open) return;
		picked = undefined;
		// The link typed last stays for a change of mind.
		if (call.discord) typed = call.discord;
	});
	/** The program runs on a computer; one that already carries the call is always there to leave. */
	const offered = $derived(thisPlatform() === 'desktop' || (open && programHere.now.on));
	$effect(() => {
		// The room's word on the program is asked for, as it may have opened before this page did.
		if (open && offered) untrack(() => call.control({ type: 'voice-program' }));
	});
	const link = $derived(discordLink(typed));
	const away = $derived(where === 'discord');

	/** Their computer's address shows to every player, so that place is for adults (core/ages.ts). */
	async function pick(place: Place): Promise<void> {
		picked = place;
		if (place !== 'mine' || programHere.now.on || (await ensureAdult('call-host'))) return;
		if (picked === 'mine') picked = undefined;
	}

	function save(): void {
		call.control(away && link ? { type: 'voice-discord', link } : { type: 'voice-discord' });
		const mine = where === 'mine';
		if (mine !== programHere.now.on) call.control({ type: 'voice-program', on: mine });
		if (!mine) void stopCarrying();
		open = false;
	}
</script>

{#snippet again()}
	<Button
		variant="quiet"
		icon="download"
		disabled={!programHere.had}
		onclick={() =>
			void downloadProgram(thisSystem()).then((got) => got || toast(t('voice.mine.cantGet')))}
		>{t('voice.mine.again')}</Button
	>
{/snippet}

<Dialog bind:open title={t('voice.call.title')}>
	<div class="form" data-testid="call-place">
		<Select
			label={t('voice.discord.where')}
			value={where}
			options={[
				{ value: 'app', label: t(offered ? 'voice.discord.ours' : 'voice.discord.here') },
				...(offered ? [{ value: 'mine', label: t('voice.mine') }] : []),
				{ value: 'discord', label: t('voice.discord.there') }
			]}
			onChange={(value) => void pick(value as Place)}
			testid="call-where"
		/>
		{#if where === 'mine'}
			<HostHere {call} />
		{:else}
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
		{/if}
	</div>
	{#snippet actions()}
		<ModalActions
			start={where === 'mine' && thisPlatform() === 'desktop' && !appCarries() ? again : undefined}
			onCancel={() => (open = false)}
			onConfirm={save}
			disabled={(away && !link) || (where === 'mine' && !programHere.now.open)}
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
