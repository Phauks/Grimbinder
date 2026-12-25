<script lang="ts" module>
	import type { SeatId } from '#lib/core/model/index.ts';

	/** What the player is planning: their vote on a nomination, a nomination, or a night answer. */
	export type PlanAbout =
		| { kind: 'vote'; voteId: string; nominee: SeatId; voted: boolean; secret: boolean }
		| { kind: 'nominate' }
		| { kind: 'answer' };
</script>

<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import type { PlayerName } from '#lib/core/data/index.ts';
	import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
	import { minutesLeft, type PlanDoes, type PlanIf } from '#lib/core/sync/slow-plans.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import PlayerBadge from '#lib/ui/seating/PlayerBadge.svelte';
	import { whenWords } from './plan-words.ts';

	/**
	 * Planning one action ahead in a slow game (plan M198): what to do, when, and on what
	 * condition. A Dialog on a computer, a sheet on a phone. Rendered anew for each plan, so what it
	 * starts from never changes under it.
	 */
	interface Props {
		about: PlanAbout;
		seats: readonly PublicSeat[];
		/** This player's own seat. */
		mine: SeatId;
		nameOf: (id: SeatId) => PlayerName;
		/** Whom this player may nominate. */
		nominees: readonly SeatId[];
		/** The day's own clock. */
		day: { startedAt: number; endsAt: number };
		/** The vote has a number to reach. */
		hasNeeded: boolean;
		onPlan: (plan: PlanDoes) => void;
		onClose: () => void;
	}

	let { about, seats, mine, nameOf, nominees, day, hasNeeded, onPlan, onClose }: Props = $props();

	const wide = new MediaQuery('min-width: 56rem', true);
	const kind = $derived(about.kind);

	// svelte-ignore state_referenced_locally
	let does = $state<'vote' | 'take-back'>(
		about.kind === 'vote' && about.voted ? 'take-back' : 'vote'
	);
	// svelte-ignore state_referenced_locally
	let nominee = $state<SeatId | undefined>(nominees[0]);
	let chosen = $state<SeatId[]>([]);

	const secret = $derived(about.kind === 'vote' && about.secret);

	const timing = $derived(kind === 'nominate' ? 'nominate' : 'vote');
	const times = $derived([
		...minutesLeft(timing, day, Date.now()).map((m) => ({
			value: String(m),
			label: whenWords(timing, m)
		})),
		// Only what the player can see for themselves: a secret vote's count is not.
		...(kind === 'vote' && does === 'vote' && hasNeeded && !secret
			? [{ value: 'short', label: t('nomination-vote.plan.when.short') }]
			: [])
	]);
	let pickedTime = $state('0');
	const time = $derived(times.some((o) => o.value === pickedTime) ? pickedTime : '0');

	interface Condition {
		value: string;
		label: string;
		group?: string;
		onlyIf?: PlanIf;
	}
	const conditions = $derived.by((): Condition[] => {
		const always = { value: 'always', label: t('nomination-vote.plan.if.always') };
		if (kind === 'nominate')
			return [
				always,
				{
					value: 'not-nominated',
					label: t('nomination-vote.plan.if.notNominated'),
					onlyIf: { kind: 'not-nominated' }
				}
			];
		if (secret) return [always];
		return [
			always,
			{
				value: 'most',
				label: t('nomination-vote.plan.if.most'),
				onlyIf: { kind: 'most' }
			},
			...seats
				.filter((s) => s.seatId !== mine)
				.map(({ seatId }) => ({
					value: `voted:${seatId}`,
					label: nameOf(seatId),
					group: t('nomination-vote.plan.if.voted'),
					onlyIf: { kind: 'voted', seatId } as const
				}))
		];
	});
	let picked = $state('always');
	const condition = $derived(conditions.find((c) => c.value === picked) ?? conditions[0]);

	const plan = $derived.by((): PlanDoes | undefined => {
		if (about.kind === 'answer')
			return chosen.length ? { does: 'answer', seats: chosen } : undefined;
		const onlyIf = condition.onlyIf ? { onlyIf: condition.onlyIf } : {};
		const minutes = minutesLeft(timing, day, Date.now()).find((m) => String(m) === time);
		if (about.kind === 'nominate')
			return nominee && minutes !== undefined
				? { does: 'nominate', nominee, when: minutes, ...onlyIf }
				: undefined;
		const { voteId } = about;
		if (does === 'vote' && time === 'short') return { does, voteId, when: 'short', ...onlyIf };
		return minutes === undefined ? undefined : { does, voteId, when: minutes, ...onlyIf };
	});

	const title = $derived(
		kind === 'vote'
			? t('nomination-vote.plan.voteTitle')
			: t(kind === 'nominate' ? 'nomination-vote.plan.nominate' : 'nomination-vote.plan.answer')
	);
	const people = (ids: readonly SeatId[]) => ids.map((id) => ({ value: id, label: nameOf(id) }));
</script>

{#snippet person(option: { label: string })}<PlayerBadge
		name={option.label as PlayerName}
	/>{/snippet}
{#snippet form()}
	<div class="form" data-testid="plan-form">
		{#if kind === 'answer'}
			<Select
				label={t('nomination-vote.plan.choose')}
				placeholder={t('nomination-vote.plan.choosePlaceholder')}
				multiple
				values={chosen}
				options={people(seats.map((s) => s.seatId))}
				onValuesChange={(ids) => (chosen = ids)}
				item={person}
			/>
			<p>{t('nomination-vote.plan.answerNote')}</p>
		{:else}
			{#if about.kind === 'vote'}
				<p class="on">
					{t('nomination-vote.plan.on')}
					<PlayerBadge name={nameOf(about.nominee)} />
				</p>
				<!-- eslint-disable-next-line grim/dropdown-choice -- as in the mockup Trevor picked, 2026-12-25 -->
				<ChoiceGroup
					label={t('nomination-vote.plan.do')}
					layout="joined"
					value={does}
					onChange={(next) => (does = next)}
					options={[
						{ value: 'vote', label: t('nomination-vote.plan.doVote') },
						{ value: 'take-back', label: t('nomination-vote.plan.doTakeBack') }
					]}
				/>
			{:else}
				<Select
					label={t('nomination-vote.plan.who')}
					value={nominee}
					options={people(nominees)}
					onChange={(id) => (nominee = id)}
					item={person}
					selected={person}
				/>
			{/if}
			<Select
				label={t('nomination-vote.plan.when')}
				value={time}
				options={times}
				onChange={(value) => (pickedTime = value)}
			/>
			<Select
				label={t('nomination-vote.plan.if')}
				value={condition.value}
				options={conditions}
				onChange={(value) => (picked = value)}
			>
				{#snippet item(option)}{#if option.group}{@render person(
							option
						)}{:else}{option.label}{/if}{/snippet}
				{#snippet selected(option)}{#if option.group}<span class="on"
							>{option.group} {@render person(option)}</span
						>{:else}{option.label}{/if}{/snippet}
			</Select>
		{/if}
		<p>{t('nomination-vote.plan.note')}</p>
	</div>
{/snippet}
{#snippet actions()}
	<ModalActions
		onCancel={onClose}
		disabled={!plan}
		onConfirm={() => {
			if (plan) onPlan(plan);
			onClose();
		}}
	/>
{/snippet}

{#if wide.current}
	<Dialog bind:open={() => true, (open) => !open && onClose()} {title} {actions}
		>{@render form()}</Dialog
	>
{:else}
	<BottomSheet bind:open={() => true, (open) => !open && onClose()} {title}
		>{@render form()}{@render actions()}</BottomSheet
	>
{/if}

<style>
	.form {
		display: grid;
		gap: var(--space-4);
	}
	.on {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
	p {
		margin: 0;
		color: var(--on-surface-muted);
	}
</style>
