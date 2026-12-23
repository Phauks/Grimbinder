<script lang="ts">
	import type { TalkAction } from '#lib/core/sync/room-voice-talks.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Icon from '#lib/ui/icons/Icon.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { talkNames } from './talk-names.ts';

	/**
	 * Private talks in the Storyteller's Players: who is talking with whom now, whatever the table
	 * may see, each with Join, seen by those in it, and End talk. No listening in unseen.
	 */
	interface Props {
		call: VoiceCall;
	}
	let { call }: Props = $props();
	const mine = $derived(call.view?.talks?.mine);
	const talks = $derived(
		[...(mine ? [mine] : []), ...(call.view?.talks?.others ?? [])].sort(
			(a, b) => (a.since ?? 0) - (b.since ?? 0)
		)
	);
	const send = (action: TalkAction) => call.control({ type: 'voice-talk', ...action });
	const clock = (at: number) => intl.date(at, { hour: 'numeric', minute: '2-digit' });
</script>

<Collapsible
	title={t('voice.talk.list')}
	storageKey="players-talks"
	band="fill"
	pinned={false}
	count={talks.length}
>
	<ul data-testid="room-talks">
		{#each talks as talk (talk.id)}
			{@const names = talkNames(call, talk.people)}
			<li>
				<span class="disc"><Icon name="lock" /></span>
				<span class="who">
					<span class="names">{names}</span>
					<span class="muted"
						>{t('voice.talk.since', { time: clock(talk.since ?? 0) })}{#if talk.watching?.length}
							· {t('voice.talk.watchedBy', { names: talkNames(call, talk.watching) })}{/if}</span
					>
				</span>
				{#if talk.id === mine?.id}
					<IconButton
						outlined
						icon="signOut"
						label={t('voice.talk.leave')}
						onclick={() => send({ do: 'leave' })}
					/>
				{:else}
					<IconButton
						outlined
						icon="mic"
						label={t('voice.talk.joinNamed', { names })}
						onclick={() => send({ do: 'enter', talk: talk.id })}
					/>
				{/if}
				<IconButton
					outlined
					icon="callRemove"
					label={t('voice.talk.endNamed', { names })}
					onclick={() => send({ do: 'end', talk: talk.id })}
				/>
			</li>
		{:else}<NoneState as="li" icon="messages" text={t('none.talks')} />{/each}
	</ul>
</Collapsible>

<style>
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding-block: calc(0.25 * var(--u));
		border-bottom: 1px solid var(--border);
	}
	.disc {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: calc(2.75 * var(--u));
		height: calc(2.75 * var(--u));
		border-radius: 50%;
		background: var(--surface-raised);
		border: 1px solid var(--border);
		color: var(--heading);
		font-size: 1.25rem;
	}
	.who {
		display: grid;
		flex: 1;
		min-width: 0;
		line-height: calc(1.2 * var(--line-spacing));
	}
	.names {
		font-family: var(--font-control);
		font-weight: var(--font-control-weight);
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.95rem;
	}
</style>
