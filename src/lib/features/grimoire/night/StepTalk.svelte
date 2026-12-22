<script lang="ts">
	import type { SeatId } from '#lib/core/model/index.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { playersDialog } from '#lib/features/room/players-dialog.svelte.ts';
	import { gameCallOf } from '#lib/features/voice/game-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { speakersIn, talkSeats } from './step-talk.svelte.ts';

	/**
	 * Message and Private talk under who a night step wakes, in an online game (Trevor,
	 * 2026-12-22, "A: Checklist first"). Message opens their chat with the Storyteller; Private
	 * talk puts them straight in a call with the Storyteller alone, and is End talk while it is on.
	 * Each is off while it can't be used: the call is off, or the player has no phone in the room.
	 * Chat with the Storyteller works whatever the game's own chat allows.
	 */
	interface Props {
		/** Who wakes for the step. */
		holders: readonly SeatId[];
		/** They learn each other, so they may talk together (Minion info). */
		together: boolean;
	}
	let { holders, together }: Props = $props();

	const host = roomHost();
	const gameCall = gameCallOf();
	const call = $derived(gameCall?.call);
	const seats = $derived(talkSeats(holders, together));
	const speakers = $derived(call ? speakersIn(call.seats, seats) : []);
	const talking = $derived(!!call?.view?.call?.some((id) => speakers.includes(id)));
	/** Whose chat Message opens: one player's, never several at once. */
	const member = $derived(
		holders.length === 1 ? host.members.find((m) => m.seatId === holders[0])?.memberId : undefined
	);
</script>

{#if host.code && call && (call.on || call.chatOn) && holders.length > 0}
	<div class="talk" data-testid="step-talk">
		<Button
			variant="quiet"
			icon="messages"
			disabled={!member}
			onclick={() => member && playersDialog.showChat(member)}>{t('day.stepMessage')}</Button
		>
		<Button
			variant={talking ? 'accent' : 'quiet'}
			icon={talking ? 'callRemove' : 'mic'}
			disabled={!call.on || speakers.length === 0}
			onclick={() => call.control({ type: 'voice-call', members: talking ? [] : speakers })}
			>{talking ? t('day.stepEndTalk') : t('day.stepTalk')}</Button
		>
	</div>
{/if}

<style>
	.talk {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-2);
		margin-top: var(--space-2);
	}
	.talk :global(.button) {
		padding-inline: var(--space-2);
	}
</style>
