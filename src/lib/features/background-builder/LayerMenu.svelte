<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import type { LayerList } from './layer-list.svelte.ts';

	/** What can be done with the chosen layer: copy it, move it up or down, delete it. */
	let { list, ondelete }: { list: LayerList; ondelete?: () => void } = $props();
</script>

<Menu
	label={t('background-builder.layerMenu')}
	items={[
		{
			value: 'up',
			label: t('background-builder.up'),
			icon: 'moveUp',
			disabled: !list.canMove(1),
			onSelect: () => list.move(1)
		},
		{
			value: 'down',
			label: t('background-builder.down'),
			icon: 'moveDown',
			disabled: !list.canMove(-1),
			onSelect: () => list.move(-1)
		},
		{
			value: 'copy',
			label: t('background-builder.copy'),
			icon: 'copy',
			disabled: !list.chosen || list.full(list.chosen.layer.kind),
			onSelect: () => list.copy()
		},
		{
			value: 'delete',
			label: t('background-builder.deleteLayer'),
			icon: 'remove',
			disabled: list.items.length < 2,
			onSelect: () => {
				list.remove();
				ondelete?.();
			}
		}
	]}
/>
