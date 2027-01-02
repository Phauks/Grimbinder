<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { useSharedWords } from '#lib/features/reference/game-words.svelte.ts';
	import { ownRoom } from '#lib/features/room/own-room.svelte.ts';
	import { refusedText } from '#lib/features/room/refused-text.ts';
	import { roomNow } from '#lib/features/room/room-now.svelte.ts';
	import GameCallSound from '#lib/features/voice/GameCallSound.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { offerToast, toast } from '#lib/ui/primitives/toaster.ts';
	import { roomNews } from './room-news.ts';

	/**
	 * This device's place in the Room while another page is open: its connection and the room's
	 * call, picked up from the Room's screen and handed back to it. The app's frame mounts it, and
	 * it draws nothing but the call's set-up and what waits for an answer.
	 */
	interface Props {
		code: string;
	}
	let { code }: Props = $props();
	useSharedWords();
	const room = ownRoom(
		() => code,
		(player) => {
			const why = refusedText(player);
			// Anything but these waits for an answer, such as their age: Join game asks.
			const over =
				player.status === 'closed' ||
				['removed', 'turned-away'].includes(player.refusedReason ?? '');
			if (over) toast(why);
			else offerToast(why, t('room.now.go'), () => void goto(resolve('/join/[code]', { code })));
			roomNow.end(code);
		}
	);
	roomNow.room = room;
	onDestroy(() => {
		if (roomNow.room === room) roomNow.room = undefined;
		roomNow.shown = false;
	});

	// The room this device ran: closed from here, or someone else's now.
	const held = untrack(() => room.hosting);
	$effect(() => {
		const { hosting, host } = room;
		roomNow.hosting = hosting;
		if (held && !hosting && host.passed !== code) roomNow.end(code);
	});

	// Someone alone in the room they opened, with no call, has nothing to keep a bar for.
	const company = $derived(
		!room.hosting ||
			(room.player?.view?.lobby?.people.length ?? 0) > 1 ||
			room.host.waiting.people.length > 0 ||
			!!room.gameCall.main?.on
	);
	$effect(() => {
		if (company) roomNow.shown = true;
	});

	// No page but the Room's shows anyone's face, so no camera comes here meanwhile.
	$effect(() => {
		const call = room.gameCall.call;
		if (!call) return;
		untrack(() => call.unseen.elsewhere(true));
		return () => call.unseen.elsewhere(false);
	});

	const news = $derived(roomNews(room.player?.view, room.hosting));
	$effect(() => {
		if (!news) return;
		const title = t(news === 'game' ? 'room.now.started' : 'room.lobby.askedTitle');
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- an address of this app, resolved
		offerToast(title, t('room.now.go'), () => void goto(roomNow.href));
	});
</script>

<GameCallSound mark={false} />
