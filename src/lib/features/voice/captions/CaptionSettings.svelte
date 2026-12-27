<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import Toggle from '#lib/ui/primitives/Toggle.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { callSettings } from '../call-settings.svelte.ts';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import CaptionsDownload from './CaptionsDownload.svelte';
	import { MODEL } from './model-files.ts';

	/**
	 * Every caption choice, in one window that the Transcript and the call's set-up open (Trevor,
	 * 2026-12-27, "A: Every switch in Caption settings"): what this device shows and keeps, then
	 * whether its owner's voice may be captioned and whose is. Reading and being captioned stay
	 * two switches that never move each other: the second is a yes to other people. Who has the
	 * download or reads captions is never shown: it can tell of someone's hearing, and the room
	 * isn't told it (the privacy page).
	 */
	interface Props {
		/** The call, where this device has one it can caption. */
		call: VoiceCall | undefined;
		/** The reading switch that pressing Download turns on: what the person came from. */
		turnsOn: 'captions' | 'transcript';
	}
	let { call, turnsOn }: Props = $props();

	let open = $state(false);

	const all = $derived(Object.keys(call?.names ?? {}));
	const on = $derived(all.filter((id) => call?.captions.state.speakers.includes(id)));
	const off = $derived(all.filter((id) => !call?.captions.state.speakers.includes(id)));
</script>

{#snippet people(title: string, ids: string[])}
	<h4>{title}</h4>
	<ul>
		{#each ids as id (id)}
			<li><PlayerBadge name={(call?.names[id] ?? '') as PlayerName} /></li>
		{:else}
			<li class="quiet">{t('voice.who.nobody')}</li>
		{/each}
	</ul>
{/snippet}

<div class="open">
	<Button icon="settings" disabled={!call} onclick={() => (open = true)}>
		{t('voice.captions.settings')}
	</Button>
</div>

{#if call}
	<Dialog bind:open title={t('voice.captions.settings')}>
		<div class="settings" data-testid="caption-settings">
			<h3>{t('voice.captions.mine')}</h3>
			<Toggle
				label={t('voice.setup.captions')}
				description={t('voice.setup.captionsHint')}
				checked={callSettings.current.captions}
				onChange={(captions) => callSettings.update({ captions })}
			/>
			<Toggle
				label={t('voice.transcript.title')}
				description={t('voice.transcript.hint')}
				checked={callSettings.current.transcript}
				onChange={(transcript) => callSettings.update({ transcript })}
			/>
			<CaptionsDownload {turnsOn} />
			<h3>{t('voice.captions.told')}</h3>
			<Toggle
				label={t('voice.setup.captionMe')}
				description={t(
					call.captions.state.kept ? 'voice.setup.captionMeKept' : 'voice.setup.captionMeHint'
				)}
				checked={callSettings.current.captionMe}
				onChange={(captionMe) => callSettings.update({ captionMe })}
			/>
			<p class="quiet">{t(call.muted.audio ? 'voice.who.micOff' : 'voice.who.micOn')}</p>
			{#if all.length > 1}
				{@render people(t('voice.who.on', { count: on.length }), on)}
				{@render people(t('voice.who.off', { count: off.length }), off)}
			{:else}
				<p class="quiet">{t('voice.who.alone')}</p>
			{/if}
			<p class="quiet note">{t('voice.transcript.note')}</p>
			<p class="quiet">
				{t('voice.transcript.model', { name: MODEL.name, version: MODEL.version })}
			</p>
		</div>
	</Dialog>
{/if}

<style>
	.open {
		display: flex;
	}
	.open > :global(*) {
		flex: 1;
	}
	.settings {
		display: grid;
		gap: var(--space-2);
	}
	h3,
	h4 {
		margin: var(--space-2) 0 0;
		color: var(--heading);
		font-size: 0.95rem;
	}
	h4 {
		color: inherit;
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	p {
		margin: 0;
	}
	.quiet {
		color: var(--on-surface-muted);
		font-size: 0.9rem;
	}
	.note {
		margin-block-start: var(--space-2);
		padding-block-start: var(--space-2);
		border-block-start: 1px solid var(--border); /* px-ok: a hairline */
	}
</style>
