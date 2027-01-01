<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import type { TalkAction } from '#lib/core/sync/room-voice-talks.ts';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { talkNames } from './talk-names.ts';
	import { talkAsk } from './talk-now.ts';

	/**
	 * What waits for an answer about a private talk, over whatever this phone shows: an
	 * invitation, someone asking to join, or who it is waiting for. It covers the reminder tray
	 * at most and moves nothing; one at a time, as the next shows once this is answered.
	 */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();
	const ask = $derived(talkAsk(call.view));
	const send = (action: TalkAction) => call.control({ type: 'voice-talk', ...action });
	const picture = $derived(
		ask &&
			call.pictures[ask.kind === 'invited' ? ask.by : ask.kind === 'asking' ? ask.who : ask.who[0]]
	);
</script>

{#snippet words(line: string)}
	{#if picture}<img src={picture} alt="" />{:else}<span class="disc"><Icon name="lock" /></span
		>{/if}
	<div class="words">
		<b>{t('voice.talk.title')}</b><span>{line}</span>{#if ask?.watching.length}<span
				class="watch"
				data-testid="talk-comes"
				><Icon name="watchers" />{t('voice.talk.comes', {
					count: ask.watching.length,
					names: talkNames(call, ask.watching)
				})}</span
			>{/if}
	</div>
{/snippet}

{#if ask}
	<div
		class="card"
		class:waits={ask.kind === 'waiting'}
		role={ask.kind === 'waiting' ? 'status' : 'alertdialog'}
		aria-label={t('voice.talk.title')}
		data-testid="talk-ask"
		data-kind={ask.kind}
	>
		{#if ask.kind === 'invited'}
			{@render words(
				t('voice.talk.invites', {
					count: ask.people.length,
					names: talkNames(call, [ask.by, ...ask.people.filter((id) => id !== ask.by)])
				})
			)}
			<div class="buttons">
				<Button variant="quiet" onclick={() => send({ do: 'decline', talk: ask.talk })}
					>{t('voice.talk.decline')}</Button
				>
				<Button variant="accent" onclick={() => send({ do: 'join', talk: ask.talk })}
					>{t('voice.talk.join')}</Button
				>
			</div>
		{:else if ask.kind === 'asking'}
			{@render words(t('voice.talk.asks', { names: talkNames(call, [ask.who]) }))}
			<div class="buttons">
				<Button variant="quiet" onclick={() => send({ do: 'turn-away', member: ask.who })}
					>{t('voice.talk.notNow')}</Button
				>
				<Button variant="accent" onclick={() => send({ do: 'let-in', member: ask.who })}
					>{t('voice.talk.letIn')}</Button
				>
			</div>
		{:else}
			{@render words(t('voice.talk.waiting', { names: talkNames(call, ask.who) }))}
			<Button variant="quiet" onclick={() => send({ do: 'cancel' })}>{t('common.cancel')}</Button>
		{/if}
	</div>
{/if}

<style>
	.card {
		position: fixed;
		inset-block-end: calc(6.5 * var(--u) + env(safe-area-inset-bottom));
		inset-inline: 0;
		margin-inline: auto;
		z-index: var(--z-overlay);
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--space-2) var(--space-3);
		width: min(calc(100vw - 2 * var(--space-4)), calc(24 * var(--u)));
		padding: var(--space-3);
		border: 1px solid var(--heading);
		border-radius: var(--radius-lg);
		background: var(--surface-raised);
		color: var(--on-surface);
		box-shadow: var(--shadow);
	}
	.waits {
		grid-template-columns: auto minmax(0, 1fr) auto;
	}
	/* Beside the pane, over the board. */
	@media (min-width: 60rem) {
		.card {
			inset-inline-end: 31.5vw;
		}
	}
	img,
	.disc {
		width: calc(3 * var(--u));
		height: calc(3 * var(--u));
		border-radius: 50%;
		object-fit: cover;
	}
	.disc {
		display: grid;
		place-items: center;
		background: var(--surface);
		color: var(--heading);
		font-size: 1.25rem;
	}
	.words {
		display: grid;
	}
	.watch {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
	}
	.words b {
		color: var(--heading);
	}
	.buttons {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
	}
</style>
