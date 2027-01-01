<script lang="ts">
	import { locale, t } from '#lib/i18n/locale.svelte.ts';
	import NoticeCard from '#lib/ui/layout/NoticeCard.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import LazyDialog from '#lib/ui/primitives/LazyDialog.svelte';
	import type { RoomPlayer } from './player.svelte.ts';

	/**
	 * A game whose Storyteller has been away too long (core/sync/room-stand-in.ts): someone
	 * watching offers to run it, the seated players agree, and with most of them they take the
	 * room over (RunGameDialog). In a game played in an evening (plan M232) that is minutes, and a
	 * player may offer when nobody is watching; in a slow one (plan M198) days. It floats over the
	 * screen, so nothing moves as it comes and goes, and closed it stays closed until there is
	 * another offer.
	 */
	let { player }: { player: RoomPlayer } = $props();

	const view = $derived(player.view?.standIn);
	const offer = $derived(view?.offer);
	const about = $derived(view && `${view.since} ${offer?.name ?? ''}`);
	let closed = $state<string>();
	const shown = $derived(!!view && player.status === 'open' && (closed !== about || !!view.take));
	const day = $derived(new Intl.DateTimeFormat(locale.current, { dateStyle: 'medium' }));

	/** Minutes away, counted on from what the room said; undefined in a slow game. */
	let minutes = $state<number>();
	$effect(() => {
		const away = view?.away;
		if (away === undefined) return void (minutes = undefined);
		const heard = Date.now();
		const count = () => (minutes = Math.floor((away + Date.now() - heard) / 60_000));
		count();
		const ticker = setInterval(count, 5_000);
		return () => clearInterval(ticker);
	});

	const slowLine = $derived.by(() => {
		if (!offer) return t('room.standIn.who');
		const { name, agreed, needed, mine } = offer;
		return mine
			? t('room.standIn.mine', { agreed, needed })
			: t('room.standIn.by', { name, agreed, needed });
	});
	const lines = $derived.by(() => {
		if (!view) return [];
		if (minutes === undefined)
			return [t('room.standIn.since', { date: day.format(view.since) }), slowLine];
		const gone = t('room.standIn.gone', { count: minutes });
		if (!offer) {
			if (!view.mayOffer) return [gone, t('room.standIn.who')];
			return [gone, t(`room.standIn.${view.mayOffer === 'seat' ? 'inviteSeat' : 'invite'}`)];
		}
		const { name, agreed, needed, players, mine, seated } = offer;
		return [
			gone,
			mine
				? t('room.standIn.yourOffer')
				: t(`room.standIn.${seated ? 'player' : 'watcher'}`, { name }),
			t('room.standIn.votes', { agreed, players, needed })
		];
	});

	// The players said yes: asked at once, and again from the card after a Cancel.
	const chosen = $derived(!!view?.take);
	let running = $derived(chosen);
</script>

{#if shown && view}
	<NoticeCard
		title={t('room.standIn.title')}
		testid="stand-in-card"
		onClose={() => (closed = about)}
	>
		<p>{lines.join(' ')}</p>
		{#snippet actions()}
			{#if view.take}
				<Button variant="accent" onclick={() => (running = true)}>{t('room.standIn.take')}</Button>
			{:else if offer?.mine}
				<Button onclick={() => player.send({ type: 'stand-in', on: false })}
					>{t('room.standIn.takeBack')}</Button
				>
			{:else if offer && view.asked}
				{@const { agreed } = view.asked}
				<Button
					variant={agreed ? 'solid' : 'accent'}
					onclick={() => player.send({ type: 'stand-in-agree', to: offer.name, on: !agreed })}
					>{t(agreed ? 'room.standIn.disagree' : 'room.standIn.agree')}</Button
				>
			{:else if view.mayOffer}
				<Button variant="accent" onclick={() => player.send({ type: 'stand-in', on: true })}
					>{t('room.standIn.offer')}</Button
				>
			{/if}
		{/snippet}
	</NoticeCard>
{/if}
<LazyDialog load={() => import('./RunGameDialog.svelte')} bind:open={running} {player} />
