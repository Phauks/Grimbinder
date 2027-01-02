<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { parseStreamHash } from '#lib/core/stream/stream-protocol.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { StreamRoom } from './stream-room.svelte.ts';
	import StreamView from './StreamView.svelte';

	/**
	 * The page a streamer adds to OBS (plan M175). Its address holds the room's code and the
	 * link's secret after the `#`, which never reaches the server's logs. While the stream is on it
	 * has no control of any kind, so nothing of the app shows on a broadcast; once it is over, or
	 * the link opens nothing, it says so and has a way back.
	 */
	let room = $state.raw<StreamRoom>();
	let opened = $state(false);

	onMount(() => {
		const open = () => {
			room?.stop();
			const link = parseStreamHash(location.hash);
			room = link && new StreamRoom(link.code, link.secret);
			opened = true;
		};
		open();
		addEventListener('hashchange', open);
		return () => {
			removeEventListener('hashchange', open);
			room?.stop();
		};
	});
	const over = $derived(opened && (!room || room.over || room.refused));
</script>

{#if over}
	<main class="over" data-testid="stream-over">
		<h1>{t('stream.page.over')}</h1>
		<p>{t('stream.page.overHint')}</p>
		<Button icon="home" href={resolve('/')} data-way-back>{t('stream.page.home')}</Button>
	</main>
{:else if room?.view}
	<StreamView
		view={room.view}
		table={room.table}
		code={room.code}
		media={room.media}
		stats={() => room?.stats()}
	/>
{/if}

<style>
	.over {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: var(--space-3);
		min-block-size: 100dvh;
		padding: var(--space-4);
		text-align: center;
	}
	h1,
	p {
		margin: 0;
	}
	p {
		color: var(--on-surface-muted);
	}
</style>
