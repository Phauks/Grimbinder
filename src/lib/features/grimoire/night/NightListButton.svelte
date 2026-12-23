<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { MessageKey } from '#lib/i18n/catalog.ts';
	import type { IconSlot } from '#lib/ui/icons/catalogue.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import { keepPlace, nightList, type NightList } from './night-list.svelte.ts';

	/**
	 * Steps the pane's Night tab through its lists, one tap each: who wakes, the whole script by
	 * name, then with its night text (Trevor, 2026-12-23: "just an icon would suffice, clicking
	 * it would showcase the differences"). Its icon and its name say which list shows.
	 */
	interface Props {
		/** The list's scroll box, whose place is kept as the list changes. */
		box?: HTMLElement;
	}

	let { box }: Props = $props();

	const FACES = {
		tonight: { icon: 'night', label: 'day.nightList.tonight' },
		script: { icon: 'asList', label: 'day.nightList.script' },
		text: { icon: 'script', label: 'day.nightList.text' }
	} as const satisfies Record<NightList, { icon: IconSlot; label: MessageKey }>;
	const face = $derived(FACES[nightList.current]);
</script>

<IconButton
	icon={face.icon}
	label={t(face.label)}
	outlined
	data-testid="night-list"
	data-list={nightList.current}
	onclick={() => keepPlace(box, () => nightList.next())}
/>
