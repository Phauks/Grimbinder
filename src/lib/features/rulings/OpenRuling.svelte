<script lang="ts">
	import type { Command } from '#lib/core/engine/index.ts';
	import type { OpenGame } from '#lib/features/game/session.svelte.ts';
	import type { ChatPerson } from '#lib/core/protocol/messages/messages-protocol.ts';
	import { roomHost } from '#lib/features/room/host.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import CountBadge from '#lib/ui/primitives/CountBadge.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { askedFrom } from './ask-draft.svelte.ts';
	import RulingAnswer from './RulingAnswer.svelte';
	import RulingPeople from './RulingPeople.svelte';
	import {
		cleanPick,
		MAX_PICK,
		type AskedRuling
	} from '#lib/core/protocol/rulings/rulings-protocol.ts';
	import { rulings } from './rulings.svelte.ts';

	/**
	 * Your open question: the answers as they come, and your ruling, which is yours alone whatever
	 * they say. The ruling is kept as a note of the game it was asked in.
	 */
	interface Props {
		game: OpenGame;
		run: (command: Command) => boolean;
		wide: boolean;
		asked: AskedRuling;
	}
	let { game, run, wide, asked }: Props = $props();

	let typed = $state('');
	let choosing = $state(false);
	let busy = $state(false);
	const ruling = $derived(cleanPick(typed));
	const answers = $derived([...asked.answers].sort((a, b) => b.at - a.at));
	const votes = (pick: string) => asked.answers.filter((answer) => answer.pick === pick).length;

	$effect(() => rulings.see(asked));

	async function during(task: () => Promise<void>): Promise<void> {
		if (busy) return;
		busy = true;
		try {
			await task();
		} catch (e) {
			toast(t('rulings.failed'), e instanceof Error ? e.message : String(e));
		} finally {
			busy = false;
		}
	}
	const rule = (how: string) =>
		during(async () => {
			const { id, text } = asked;
			await rulings.rule(id, how);
			if (!how || game.viewOnly || !askedFrom(id, game.game.gameId)) return;
			run({
				type: 'SetGameNote',
				title: t('rulings.note', { ruling: how }),
				text,
				hidden: true
			});
		});
	const askMore = (people: ChatPerson[], strangers: number) =>
		during(async () => {
			if (!people.length && !strangers) return;
			await rulings.askMore(
				asked.id,
				{ to: people.map(({ id }) => id), public: strangers > 0 },
				roomHost().code
			);
		});
</script>

{#snippet item({ value, label }: { value: string; label: string })}
	{label}
	<CountBadge count={votes(value)} />
{/snippet}

<section data-testid="open-ruling">
	<p class="question">{asked.text}</p>
	<div class="people">
		<span>{t('rulings.asked.people', { count: asked.people.length + asked.strangers })}</span>
		<Button variant="quiet" icon="add" disabled={busy} onclick={() => (choosing = true)}
			>{t('rulings.asked.more')}</Button
		>
	</div>
	{#if answers.length}
		<ul aria-label={t('rulings.answers')}>
			{#each answers as answer (answer.line)}<li><RulingAnswer id={asked.id} {answer} /></li>{/each}
		</ul>
	{:else}<NoneState testid="ruling-no-answers" icon="faq" text={t('none.answers')} />{/if}
	{#if asked.picks.length}
		<ChoiceGroup
			label={t('rulings.yours')}
			layout="joined"
			value={ruling}
			options={asked.picks.map((pick) => ({ value: pick, label: pick }))}
			{item}
			onChange={(pick) => (typed = pick)}
		/>
	{:else}
		<TextField label={t('rulings.yours')} maxlength={MAX_PICK} bind:value={typed} />
	{/if}
	<Button variant="accent" icon="check" disabled={!ruling || busy} onclick={() => void rule(ruling)}
		>{asked.picks.length && ruling
			? t('rulings.rule', { ruling })
			: t('rulings.rule.typed')}</Button
	>
	<Button variant="quiet" disabled={busy} onclick={() => void rule('')}>{t('rulings.close')}</Button
	>
</section>

<RulingPeople
	bind:open={choosing}
	{wide}
	room={roomHost().code}
	gameId={asked.gameId}
	picked={[]}
	without={asked.people}
	strangersAsked={asked.strangers}
	confirmLabel={t('rulings.askNobody')}
	onPick={(people, strangers) => void askMore(people, strangers)}
/>

<style>
	section {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}
	.question {
		margin: 0;
		font-size: 1.05rem;
		line-height: calc(1.4 * var(--line-spacing));
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	.people {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		color: var(--on-surface-muted);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li + li {
		border-top: var(--border-width) solid var(--border);
	}
</style>
