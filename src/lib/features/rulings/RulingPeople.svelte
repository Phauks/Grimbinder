<script lang="ts">
	import FriendRows from '#lib/features/friends/FriendRows.svelte';
	import { nameOf } from '#lib/features/messages/chat-view.ts';
	import type { ChatPerson } from '#lib/core/protocol/messages/messages-protocol.ts';
	import { gameName } from '#lib/features/workshop/workshop-names.ts';
	import { workshopList } from '#lib/features/workshop/workshop-list.svelte.ts';
	import MessagesPanel from '#lib/features/messages/MessagesPanel.svelte';
	import { AGES } from '#lib/core/ages.ts';
	import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import SearchField from '#lib/ui/primitives/SearchField.svelte';
	import TickButton from '#lib/ui/primitives/TickButton.svelte';
	import {
		MAX_ASKED,
		MAX_PUBLIC,
		type RulingAudience
	} from '#lib/core/protocol/rulings/rulings-protocol.ts';
	import { rulings } from './rulings.svelte.ts';

	/**
	 * Who a question goes to (Trevor, 2026-12-23: "make sure people sign off, and storytellers
	 * should choose who it goes out to"): everyone who said yes to questions, knows this game
	 * (Trevor, 2026-12-25) and isn't in it, by name, with a tick for each and one for a whole group. The general public is one tick
	 * (Trevor, 2026-12-25): the server chooses who, and names nobody. Nobody is ticked to begin with.
	 */
	interface Props {
		open: boolean;
		wide: boolean;
		/** The game's room, whose people are never listed. */
		room?: string;
		/** The game it is about (`RulingQuestion.gameId`); none for one that isn't on the Workshop. */
		gameId?: string;
		picked: readonly ChatPerson[];
		/** How many of the general public are picked, at most; 0 for none. */
		strangers?: number;
		/** Asked already: not offered. */
		without?: readonly ChatPerson[];
		/** How many of the general public were asked already. */
		strangersAsked?: number;
		confirmLabel: string;
		onPick: (people: ChatPerson[], strangers: number) => void;
		/** Takes the question to the forum, offered while nobody from the general public can be asked. */
		onForum?: () => void;
	}
	let {
		open = $bindable(),
		wide,
		room,
		gameId,
		picked,
		strangers = 0,
		without = [],
		strangersAsked = 0,
		confirmLabel,
		onPick,
		onForum
	}: Props = $props();

	let audience = $state.raw<RulingAudience>();
	let problem = $state('');
	let query = $state('');
	let everyone = $state(false);
	let ticked = $state.raw<ReadonlySet<string>>(new Set());

	$effect(() => {
		if (!open) return;
		query = '';
		problem = '';
		audience = undefined;
		everyone = strangers > 0;
		ticked = new Set(picked.map(({ id }) => id));
		let current = true;
		rulings.people(room, gameId).then(
			(found) => current && (audience = found),
			(e: unknown) => current && (problem = e instanceof Error ? e.message : String(e))
		);
		return () => (current = false);
	});

	const asked = $derived(new Set(without.map(({ id }) => id)));
	const sections = $derived(
		audience &&
			[
				{ key: 'friends', name: t('rulings.people.friends'), people: audience.friends },
				...audience.groups.map(({ chat, name, people }) => ({ key: chat, name, people }))
			]
				.map((section) => ({
					...section,
					people: section.people.filter(({ id }) => !asked.has(id))
				}))
				.filter(({ people }) => people.length)
	);
	/** Those ticked who can still be asked: someone picked last time may have joined the game. */
	const chosen = $derived([
		...new Map(
			(sections ?? [])
				.flatMap(({ people }) => people)
				.filter(({ id }) => ticked.has(id))
				.map((person) => [person.id, person])
		).values()
	]);
	/** How many of the general public it could go to, and does once ticked. */
	const left = $derived(MAX_PUBLIC - strangersAsked);
	const reach = $derived(Math.max(0, Math.min(audience?.public ?? 0, left)));
	const sent = $derived(everyone ? reach : 0);
	const matching = (people: ChatPerson[]) =>
		people.filter((person) => nameOf(person).toLowerCase().includes(query.trim().toLowerCase()));

	async function tickPublic(on: boolean): Promise<void> {
		everyone = on && (await ensureAdult('public-rulings'));
	}
	function tick(people: readonly ChatPerson[], on: boolean): void {
		const ids = people.map(({ id }) => id);
		ticked = new Set(on ? [...ticked, ...ids] : [...ticked].filter((id) => !ids.includes(id)));
	}
</script>

{#snippet label(person: ChatPerson)}{nameOf(person)}{/snippet}
{#snippet actions(person: ChatPerson)}
	<TickButton
		label={t('rulings.people.pick', { name: nameOf(person) })}
		checked={ticked.has(person.id)}
		onChange={(on) => tick([person], on)}
	/>
{/snippet}

<MessagesPanel bind:open {wide} title={t('rulings.to.none')}>
	<form
		class="form"
		onsubmit={(event) => {
			event.preventDefault();
			onPick(chosen, sent);
			open = false;
		}}
	>
		<SearchField
			label={t('rulings.people.find')}
			placeholder={t('rulings.people.find')}
			bind:value={query}
		/>
		<p class="line">
			{gameId
				? t('rulings.people.game', { game: gameName(gameId, workshopList.games) })
				: t('rulings.people.anyGame')}
		</p>
		<div class="people" {@attach moreGlow} data-testid="ruling-people">
			{#if !sections}
				<p class="line">{problem || t('friends.loading')}</p>
			{:else}
				<section aria-label={t('rulings.public')}>
					<header>
						<h3>{t('rulings.public')}</h3>
						<TickButton
							label={t('rulings.people.public')}
							checked={sent > 0}
							disabled={!reach}
							onChange={(on) => void tickPublic(on)}
						/>
					</header>
					<p class="line about">
						{reach
							? t('rulings.people.publicLine', { count: reach, age: AGES['public-rulings'] })
							: left > 0
								? gameId
									? t('rulings.people.publicNone', { game: gameName(gameId, workshopList.games) })
									: t('rulings.people.publicNoGame')
								: t('rulings.people.publicFull', { count: strangersAsked })}
					</p>
					{#if !reach && onForum}
						<Button
							icon="forum"
							onclick={() => {
								open = false;
								onForum();
							}}>{t('rulings.forum')}</Button
						>
					{/if}
				</section>
				{#each sections as { key, name, people } (key)}
					{@const all = people.every(({ id }) => ticked.has(id))}
					<section aria-label={name}>
						<header>
							<h3>{name}</h3>
							<TickButton
								label={t('rulings.people.all', { name })}
								checked={all}
								onChange={(on) => tick(people, on)}
							/>
						</header>
						<FriendRows
							items={matching(people)}
							key={({ id }) => id}
							testid="ruling-people-{key}"
							none={{ icon: 'friends', text: t('none.matches') }}
							person={(person) => person}
							{label}
							{actions}
						/>
					</section>
				{:else}
					<p class="line">{t('rulings.people.nobody')}</p>
				{/each}
			{/if}
		</div>
		<ModalActions
			{confirmLabel}
			disabled={chosen.length + sent > MAX_ASKED ||
				(!chosen.length && !sent && !picked.length && !strangers)}
			onCancel={() => (open = false)}
			submit
		/>
	</form>
</MessagesPanel>

<style>
	.form {
		display: grid;
		gap: var(--space-3);
	}
	/* One height however many there are, so the buttons under it stay put. */
	.people {
		display: grid;
		align-content: start;
		gap: var(--space-3);
		block-size: 45dvh;
		overflow: auto;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		border-bottom: var(--card-border);
	}
	h3 {
		margin: 0;
		color: var(--heading);
		font-size: 1rem;
	}
	.about {
		padding-block: var(--space-2);
	}
	.line {
		margin: 0;
		color: var(--on-surface-muted);
		line-height: calc(1.4 * var(--line-spacing));
	}
</style>
