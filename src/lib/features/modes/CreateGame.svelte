<script lang="ts">
	import { useCreateSlot } from './create-game.ts';

	/**
	 * New game's Create game, as the game chosen makes it: what runs when it is pressed. The button
	 * is the one under New game (NewGameFoot), on its page or in the dialog it is in.
	 */
	interface Props {
		disabled?: boolean;
		onclick: () => void;
	}
	let { disabled = false, onclick }: Props = $props();

	const give = useCreateSlot();
	$effect(() => {
		give?.({
			run: () => onclick(),
			get disabled() {
				return disabled;
			}
		});
		return () => give?.(undefined);
	});
</script>
