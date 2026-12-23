<script lang="ts">
	import {
		conditionFor,
		conditionOf,
		CONDITIONS,
		isOwn,
		type Condition,
		type ConditionKind
	} from '#lib/core/one-night/edit.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import BuilderRow from '../BuilderRow.svelte';

	/**
	 * The ways one team or role wins: any one of them, when everything in it holds. Each is a
	 * row of what must be so, with the role it asks about.
	 */
	interface Props {
		ways: readonly (readonly Condition[])[];
		/** Where they are in the file (`game.alignments[0].wins`), and the format's name for them. */
		path: string;
		name: string;
		roles: readonly { value: string; label: string }[];
		/** One role's own, which may ask what became of its player. */
		own?: boolean;
		onChange: (ways: Condition[][]) => void;
		onGuide: () => void;
	}
	let { ways, path, name, roles, own = false, onChange, onGuide }: Props = $props();

	const kinds = $derived(
		(Object.keys(CONDITIONS) as ConditionKind[])
			.filter((kind) => own || !isOwn(kind))
			.map((kind) => ({ value: kind, label: t(`night-designer.condition.${kind}`) }))
	);
	const firstRole = $derived(roles[0]?.value ?? '');
	const plain = $derived(ways.map((way) => [...way]));
	const fresh = () => conditionFor(own ? 'ownDies' : 'dies', firstRole);
	const withWay = (i: number, way: Condition[]) => onChange(plain.with(i, way));
	const addWay = () => onChange([...plain, [fresh()]]);
</script>

{#each plain as way, i (i)}
	<BuilderRow
		label={t(i ? 'night-designer.orWhen' : 'night-designer.winsWhen')}
		{name}
		path="{path}[{i}]"
		wide
		{onGuide}
	>
		<div class="way">
			{#each way as condition, n (n)}
				{@const { kind, role } = conditionOf(condition)}
				{@const label = t(`night-designer.condition.${kind}`)}
				<div class="condition">
					<span class="and">{n ? t('night-designer.and') : ''}</span>
					<Select
						label={t('night-designer.condition')}
						hideLabel
						value={kind}
						options={kinds}
						onChange={(k) => withWay(i, way.with(n, conditionFor(k, role ?? firstRole)))}
					/>
					<Select
						label={t('night-designer.role')}
						hideLabel
						value={role}
						options={[...roles]}
						placeholder={t('common.none')}
						disabled={!CONDITIONS[kind]}
						onChange={(r) => withWay(i, way.with(n, conditionFor(kind, r)))}
					/>
					<DeleteButton
						label={t('night-designer.removeCondition', { condition: label })}
						onclick={() => withWay(i, way.toSpliced(n, 1))}
					/>
				</div>
			{/each}
			<div class="add">
				<Button
					variant="field"
					icon="add"
					onclick={() => withWay(i, [...way, conditionFor('someDies', firstRole)])}
				>
					{t('night-designer.addAnd')}
				</Button>
				{#if i === plain.length - 1}
					<Button variant="field" icon="add" onclick={addWay}>{t('night-designer.addWay')}</Button>
				{/if}
			</div>
		</div>
	</BuilderRow>
{:else}
	<BuilderRow label={t('night-designer.winsWhen')} {name} {path} wide {onGuide}>
		<div class="add">
			<NoneState icon="achievement" text={t('none.ways')} />
			<Button variant="field" icon="add" onclick={addWay}>{t('night-designer.firstWay')}</Button>
		</div>
	</BuilderRow>
{/each}

<style>
	.way {
		display: grid;
		gap: var(--space-2);
	}
	.condition {
		display: grid;
		grid-template-columns: 2.2rem minmax(0, 1fr) minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
	}
	.and {
		color: var(--on-surface-muted);
	}
	.add {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
	/* A narrow card gives what must be so a line of its own, its role under it. */
	@container builder (max-width: 30rem) {
		.condition {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.condition > :global(:nth-child(2)) {
			grid-column: 1 / -1;
		}
		.and {
			grid-column: 1 / -1;
		}
		.and:empty {
			display: none;
		}
	}
</style>
