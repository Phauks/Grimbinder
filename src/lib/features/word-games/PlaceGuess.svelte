<script lang="ts">
	import type { PlaceRules } from '#lib/core/word-games/place-rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';

	/** The one who doesn't know the place names it: one try. */
	interface Props {
		rules: PlaceRules;
		label: string;
		onguess: (place: string) => void;
	}

	let { rules, label, onguess }: Props = $props();
	let guess = $state('');
</script>

<Select
	{label}
	value={guess}
	options={rules.places.map((p) => ({ value: p.name, label: p.name }))}
	onChange={(v) => (guess = v)}
	testid="{rules.id}-guess"
/>
<div class="actions">
	<Button variant="accent" disabled={!guess} onclick={() => onguess(guess)}
		>{t('word-games.reveal.place')}</Button
	>
</div>
