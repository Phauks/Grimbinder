<script lang="ts">
	import type { TalkAction } from '#lib/core/sync/room-voice-talks.ts';
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Collapsible from '#lib/ui/primitives/Collapsible.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import CallPerson from '../places/CallPerson.svelte';
	import type { VoiceCall } from '../voice-call.svelte.ts';
	import { talkNames } from './talk-names.ts';

	/**
	 * The private talks in Places: who is talking with whom now, as far as this device may know,
	 * each with Ask to join, or Watch for a spectator. The Storyteller (`runs`) sees them all, with
	 * Join, seen by those in it, and End talk. No listening in unseen.
	 */
	interface Props {
		call: VoiceCall;
		runs?: boolean;
	}
	let { call, runs = false }: Props = $props();
	const told = $derived(call.view?.talks);
	const mine = $derived(told?.mine?.since === undefined ? undefined : told.mine);
	const talks = $derived(
		[...(mine ? [mine] : []), ...(told?.others ?? [])].sort(
			(a, b) => (a.since ?? 0) - (b.since ?? 0)
		)
	);
	/** The game keeps from players who is talking (`talksDay`, `talksNight`). */
	const hidden = $derived.by(() => {
		const rules = call.view?.communication;
		const rule = call.view?.phase === 'night' ? rules?.talksNight : rules?.talksDay;
		return rule === 'hidden' && !runs && !told?.mayWatch;
	});
	const send = (action: TalkAction) => call.control({ type: 'voice-talk', ...action });
	const clock = (at: number) => intl.date(at, { hour: 'numeric', minute: '2-digit' });
</script>

<Collapsible
	title={t('voice.talk.list')}
	storageKey="places-talks"
	pinned={false}
	count={hidden ? 0 : talks.length}
>
	<ul data-testid="room-talks">
		{#each talks as talk (talk.id)}
			{@const names = talkNames(call, talk.people)}
			<li>
				<span class="who">
					<span class="people"
						>{#each talk.people as who (who)}<CallPerson {call} {who} />{/each}</span
					>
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
				{:else if runs}
					<IconButton
						outlined
						icon="join"
						label={t('voice.talk.joinNamed', { names })}
						onclick={() => send({ do: 'enter', talk: talk.id })}
					/>
				{:else if told?.mayWatch}
					<Button
						icon="watchers"
						disabled={told.watching === talk.id}
						onclick={() => send({ do: 'watch', talk: talk.id })}>{t('voice.talk.watch')}</Button
					>
				{:else}
					<Button
						icon="messages"
						disabled={!told?.may || told.asked?.includes(talk.id)}
						onclick={() => send({ do: 'ask', talk: talk.id })}>{t('voice.talk.ask')}</Button
					>
				{/if}
				{#if runs}
					<IconButton
						outlined
						icon="callRemove"
						label={t('voice.talk.endNamed', { names })}
						onclick={() => send({ do: 'end', talk: talk.id })}
					/>
				{/if}
			</li>
		{:else}<NoneState
				as="li"
				icon="messages"
				text={t(hidden ? 'voice.talk.hidden' : 'none.talks')}
			/>{/each}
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
	.who {
		display: grid;
		flex: 1;
		min-width: 0;
		line-height: calc(1.2 * var(--line-spacing));
	}
	.people {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-3);
	}
	.muted {
		color: var(--on-surface-muted);
		font-size: 0.95rem;
	}
</style>
