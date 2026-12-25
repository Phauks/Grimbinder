<script lang="ts">
	import { locale, t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import type { RoomPlayer } from './player.svelte.ts';

	/**
	 * A slow game whose Storyteller has been away for days (plan M198, core/sync/room-stand-in.ts):
	 * someone watching offers to run it, the seated players agree, and with most of them they take
	 * the room over. It floats over the screen, so nothing moves as it comes and goes, and closed
	 * it stays closed until there is another offer.
	 */
	let { player }: { player: RoomPlayer } = $props();

	const view = $derived(player.view?.standIn);
	const offer = $derived(view?.offer);
	const about = $derived(view && `${view.since} ${offer?.name ?? ''}`);
	let closed = $state<string>();
	const shown = $derived(!!view && player.status === 'open' && (closed !== about || !!view.take));
	const day = $derived(new Intl.DateTimeFormat(locale.current, { dateStyle: 'medium' }));

	const line = $derived.by(() => {
		if (!offer) return t('room.standIn.who');
		const { name, agreed, needed, mine } = offer;
		return mine
			? t('room.standIn.mine', { agreed, needed })
			: t('room.standIn.by', { name, agreed, needed });
	});
</script>

{#if shown && view}
	<section class="card" aria-labelledby="stand-in-title" data-testid="stand-in-card">
		<div class="head">
			<h2 id="stand-in-title">{t('room.standIn.title')}</h2>
			<IconButton icon="close" label={t('common.close')} onclick={() => (closed = about)} />
		</div>
		<p>{t('room.standIn.since', { date: day.format(view.since) })} {line}</p>
		<div class="actions">
			{#if view.take}
				<Button variant="accent" onclick={() => player.transferOffers++}
					>{t('room.standIn.take')}</Button
				>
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
		</div>
	</section>
{/if}

<style>
	.card {
		box-sizing: border-box;
		inline-size: min(100%, calc(26 * var(--u)));
		padding: var(--space-2) var(--space-3) var(--space-3);
		border: 0.0625rem solid var(--accent);
		border-radius: var(--card-radius);
		background: var(--surface-raised);
		color: var(--on-surface);
		box-shadow: var(--shadow);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	h2 {
		margin: 0;
		color: var(--heading);
		font-family: var(--font-heading);
		font-size: 1.15rem;
	}
	p {
		margin: 0 0 var(--space-3);
	}
	.actions {
		display: flex;
		justify-content: flex-end;
	}
</style>
