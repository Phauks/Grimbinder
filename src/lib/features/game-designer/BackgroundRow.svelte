<script lang="ts">
	import { resolve } from '$app/paths';
	import { libraryBackgrounds } from '#lib/features/board/library-backgrounds.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import BuilderRow from './BuilderRow.svelte';
	import type { Designer } from './designer.svelte.ts';

	/**
	 * The background a game's board shows where nobody has chosen one (M201): a copy of one in the
	 * Library, made in the Background builder or added from the Workshop.
	 */
	let { designer }: { designer: Designer } = $props();

	const NONE = 'none';
	/** The game's own copy, when the Library's is gone or has changed since. */
	const HELD = 'held';

	$effect(() => void libraryBackgrounds.load());
	const mine = $derived(
		libraryBackgrounds.list.flatMap(({ id, name, scene }) =>
			scene.kind === 'layers' ? [{ id, name, layers: scene.layers }] : []
		)
	);
	const held = $derived(designer.background);
	const same = $derived(
		held && mine.find((b) => JSON.stringify(b.layers) === JSON.stringify(held.layers))
	);

	function choose(id: string) {
		if (id === HELD) return;
		const picked = mine.find((b) => b.id === id);
		designer.set(
			['background'],
			picked && $state.snapshot({ name: picked.name, layers: picked.layers })
		);
	}
</script>

<BuilderRow
	label={t('modes.builder.background')}
	path="background"
	field="background"
	labelId="builder-background"
>
	<div class="choice">
		<Select
			label={t('modes.builder.background')}
			labelledBy="builder-background"
			value={!held ? NONE : (same?.id ?? HELD)}
			options={[
				{
					value: NONE,
					label: t('common.none'),
					description: t('modes.builder.backgroundNone')
				},
				...(held && !same
					? [{ value: HELD, label: held.name, description: t('modes.builder.backgroundHeld') }]
					: []),
				...mine.map(({ id, name }) => ({
					value: id,
					label: name,
					description: t('settings.backgroundLibrary')
				}))
			]}
			onChange={choose}
		/>
		<Button variant="quiet" icon="add" href={resolve('/background-builder')}>
			{t('modes.builder.backgroundMake')}
		</Button>
	</div>
</BuilderRow>

<style>
	.choice {
		display: grid;
		justify-items: start;
		gap: var(--space-2);
	}
</style>
