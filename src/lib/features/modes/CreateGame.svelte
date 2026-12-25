<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { useCreateSlot } from './create-game.ts';

	/**
	 * New game's Create game: at the end of its page, or at the foot of the dialog New game is in,
	 * which draws it (NewGameDialog.svelte).
	 */
	interface Props {
		disabled?: boolean;
		onclick: () => void;
	}
	let { disabled = false, onclick }: Props = $props();

	const give = useCreateSlot();
	$effect(() => {
		if (!give) return;
		give({
			run: () => onclick(),
			get disabled() {
				return disabled;
			}
		});
		return () => give(undefined);
	});
</script>

{#if !give}
	<Button variant="accent" icon="grimoire" {disabled} {onclick} data-testid="create-game"
		>{t('modes.start')}</Button
	>
{/if}
