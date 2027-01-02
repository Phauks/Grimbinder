<script lang="ts">
	import { roomNow } from '#lib/features/room/room-now.svelte.ts';
	import type { OwnRoom } from '#lib/features/room/own-room.svelte.ts';
	import CallBar from '#lib/features/voice/CallBar.svelte';
	import CallControls from '#lib/features/voice/CallControls.svelte';
	import LiveMark from '#lib/features/voice/LiveMark.svelte';
	import { showGameCall } from '#lib/features/voice/game-call.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { roomNews } from './room-news.ts';

	/**
	 * The Room this device is in, on every other page: what goes on there, its microphone and
	 * camera, and the way out. Leaving here only steps out, as opening another page once did: the
	 * room stays open, and its code lets this device back in.
	 */
	interface Props {
		room: OwnRoom;
		foot?: boolean;
	}
	let { room, foot = false }: Props = $props();
	// The frame draws a new bar for another room.
	// svelte-ignore state_referenced_locally
	showGameCall(room.gameCall);

	const call = $derived(room.gameCall.call);
	const talks = $derived(!!call?.on && call.reachable);
	const view = $derived(room.player?.view);
	const line = $derived.by(() => {
		const news = roomNews(view, room.hosting);
		if (news === 'asked') return t('room.lobby.askedTitle');
		if (news === 'game') return t('room.lobby.gameOn');
		if (room.player?.waiting) return t('room.waiting.title');
		if (view?.scriptVote && !room.hosting) return t('room.scriptVote.title');
		if (call?.on && call.problem) return call.problem;
		if (!view) return t('room.connecting');
		const people = t('room.lobby.people', { count: view.lobby?.people.length ?? 1 });
		const outside = room.hosting ? room.host.waiting.people.length : 0;
		return outside ? t('room.waiting.withRoom', { people, count: outside }) : people;
	});
</script>

{#snippet mark()}<LiveMark />{/snippet}
{#snippet buttons()}
	{#if call && talks}<CallControls {call} react={false} />{/if}
	<IconButton
		outlined
		icon="leave"
		label={t('room.lobby.leave')}
		data-testid="room-bar-leave"
		onclick={() => roomNow.end()}
	/>
{/snippet}

<CallBar
	href={roomNow.href}
	label={t('room.now.label')}
	icon="room"
	name={t('room.lobby.title')}
	{line}
	live={call?.status === 'in'}
	{foot}
	oneRow={foot || !talks}
	testid="room-bar"
	aside={mark}
	{buttons}
/>
