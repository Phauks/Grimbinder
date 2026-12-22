<script lang="ts">
	import { SPYFALL_PLACES } from '#lib/core/word-games/spyfall.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';

	/** The Spy names the place: one try. */
	interface Props {
		label: string;
		onguess: (place: string) => void;
	}

	let { label, onguess }: Props = $props();
	let guess = $state('');
</script>

<Select
	{label}
	value={guess}
	options={SPYFALL_PLACES.map((p) => ({ value: p.name, label: p.name }))}
	onChange={(v) => (guess = v)}
	testid="spyfall-guess"
/>
<div class="actions">
	<Button variant="accent" disabled={!guess} onclick={() => onguess(guess)}
		>{t('word-games.reveal.place')}</Button
	>
</div>
