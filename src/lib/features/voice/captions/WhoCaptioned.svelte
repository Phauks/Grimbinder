<script lang="ts">
	import type { PlayerName } from '#lib/core/data/index.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import CaptionMyVoice from './CaptionMyVoice.svelte';
	import CaptionsDownload from './CaptionsDownload.svelte';

	/**
	 * Whose voices can be captioned, in a list the Transcript opens (Trevor, 2026-12-25: "be more
	 * clear about who has and has not installed or activated", then "A: A list you open"): this
	 * person's own switch, microphone and download first, then everyone by name. Who has the
	 * download or reads captions is never shown: it can tell of someone's hearing, and the room
	 * isn't told it (the privacy page).
	 */
	interface Props {
		/** The call, where this device has one it can caption. */
		call: VoiceCall | undefined;
	}
	let { call }: Props = $props();

	let open = $state(false);

	// With this person too: their own switch is in the list, so the count must move with it.
	const all = $derived(Object.keys(call?.names ?? {}));
	const on = $derived(all.filter((id) => call?.captions.state.speakers.includes(id)));
	const off = $derived(all.filter((id) => !call?.captions.state.speakers.includes(id)));
</script>

{#snippet people(title: string, ids: string[])}
	<h3>{title}</h3>
	<ul>
		{#each ids as id (id)}
			<li><PlayerBadge name={(call?.names[id] ?? '') as PlayerName} /></li>
		{:else}
			<li class="quiet">{t('voice.who.nobody')}</li>
		{/each}
	</ul>
{/snippet}

<div class="open">
	<Button disabled={!call} onclick={() => (open = true)}>
		{all.length ? t('voice.who.count', { on: on.length, all: all.length }) : t('voice.who.button')}
	</Button>
</div>

{#if call}
	<Dialog bind:open title={t('voice.who.title')}>
		<div class="who" data-testid="who-captioned">
			<CaptionMyVoice kept={call.captions.state.kept} />
			<p class="quiet">{t(call.muted.audio ? 'voice.who.micOff' : 'voice.who.micOn')}</p>
			<CaptionsDownload turnsOn="transcript" />
			{#if all.length > 1}
				{@render people(t('voice.who.on', { count: on.length }), on)}
				{@render people(t('voice.who.off', { count: off.length }), off)}
			{:else}
				<p class="quiet">{t('voice.who.alone')}</p>
			{/if}
		</div>
	</Dialog>
{/if}

<style>
	.open {
		display: flex;
		margin-block-end: var(--space-2);
	}
	.open > :global(*) {
		flex: 1;
	}
	.who {
		display: grid;
		gap: var(--space-2);
	}
	h3 {
		margin: var(--space-2) 0 0;
		color: var(--heading);
		font-size: 0.95rem;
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
</style>
