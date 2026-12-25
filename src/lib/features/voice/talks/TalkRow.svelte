<script lang="ts">
	import type { TalkAction } from '#lib/core/sync/room-voice-talks.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import { gameCallOf } from '../game-call.svelte.ts';
	import TalkAskButton from './TalkAskButton.svelte';
	import { talkNames } from './talk-names.ts';
	import { talkOfOther } from './talk-now.ts';

	/**
	 * Private talk with the player in this seat, in the seat's sheet, or with the Storyteller, who
	 * has none (`who`): ask them to talk, or, where
	 * the game lets the table see who is talking, say with whom they are and ask to join. A
	 * spectator watches their talk instead, a hidden one too. Nothing on your own seat, nor while the game has no private talks.
	 */
	interface Props {
		seatId?: string;
		/** Whom it is, by speaker id, when they have no seat. */
		who?: string;
		/** Asked: the sheet closes, and the wait shows over the board (TalkAskCard). */
		onsent: () => void;
	}
	let { seatId, who: named, onsent }: Props = $props();
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const who = $derived(
		named ??
			(call && Object.keys(call.seats).find((id) => call.seats[id] === seatId && id !== call.you))
	);
	const own = $derived(!named && !!call?.you && call.seats[call.you] === seatId);
	const talks = $derived(call?.view?.talks);
	const other = $derived(talkOfOther(call?.view, who));
	const here = $derived(!!who && !!talks?.mine?.since && talks.mine.people.includes(who));
	function send(action: TalkAction) {
		call?.control({ type: 'voice-talk', ...action });
		onsent();
	}
</script>

{#if call?.on && (talks?.may || talks?.mayWatch) && !own}
	<div class="row" data-testid="talk-row">
		<span class="label">{t('voice.call.title')}</span>
		<span class="what">
			{#if who && here}{t('voice.talk.here')}
			{:else if who && other}
				<span
					>{t('voice.talk.with', {
						names: talkNames(
							call,
							other.people.filter((id) => id !== who)
						)
					})}</span
				>
				{#if talks.mayWatch}
					<Button
						icon="watchers"
						disabled={talks.watching === other.id}
						onclick={() => send({ do: 'watch', talk: other.id })}>{t('voice.talk.watch')}</Button
					>
				{:else}
					<Button
						icon="messages"
						disabled={talks.asked?.includes(other.id)}
						onclick={() => send({ do: 'ask', talk: other.id })}>{t('voice.talk.ask')}</Button
					>
				{/if}
			{:else if talks.mayWatch}<NoneState inline />
			{:else}<TalkAskButton {call} {who} {onsent} />{/if}
		</span>
	</div>
{/if}

<style>
	/* The sheet's own rows (PlayerGrim). */
	.row {
		display: grid;
		grid-template-columns: calc(6 * var(--u)) 1fr;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		min-height: var(--tap-target);
		padding: var(--space-1) 0;
		border-bottom: 1px solid var(--border);
	}
	.label {
		font-family: var(--font-control);
		font-weight: 600;
	}
	.what {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
</style>
