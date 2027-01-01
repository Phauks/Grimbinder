<script lang="ts" generics="L extends object, I extends WorkLayer<L>">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Menu from '#lib/ui/primitives/Menu.svelte';
	import type { LayerStack, WorkLayer } from './layer-stack.svelte.ts';

	/** What can be done with the chosen layer: copy it, move it up or down, delete it. */
	let { list, ondelete }: { list: LayerStack<L, I>; ondelete?: () => void } = $props();
</script>

<Menu
	label={t('layers.menu')}
	items={[
		{
			value: 'up',
			label: t('layers.up'),
			icon: 'moveUp',
			disabled: !list.canMove(1),
			onSelect: () => list.move(1)
		},
		{
			value: 'down',
			label: t('layers.down'),
			icon: 'moveDown',
			disabled: !list.canMove(-1),
			onSelect: () => list.move(-1)
		},
		{
			value: 'copy',
			label: t('layers.copy'),
			icon: 'copy',
			disabled: !list.canCopy,
			onSelect: () => list.copy()
		},
		{
			value: 'delete',
			label: t('layers.delete'),
			icon: 'remove',
			disabled: list.items.length < 2,
			onSelect: () => {
				list.remove();
				ondelete?.();
			}
		}
	]}
/>
