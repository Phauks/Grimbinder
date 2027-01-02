<script lang="ts">
	import type { SeatView } from '#lib/core/elections/game.ts';
	import type { ElectionRules } from '#lib/core/elections/rules.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import PictureCard from '#lib/ui/cards/PictureCard.svelte';
	import HoldToSee from '#lib/ui/primitives/HoldToSee.svelte';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { pictureOf, rolePicture } from './election-pictures.ts';
	import { roleName, sideOfRole } from './election-words.ts';

	/**
	 * A seat's role, face down beside its other cards and turned up only while held, so a
	 * neighbour glancing at the device sees nothing. What it knows shows beside it meanwhile
	 * (ElectionKnows), which `held` tells whoever draws both.
	 */
	interface Props {
		rules: ElectionRules;
		mine: SeatView;
		/** Whose role, named on the button when one device goes round. */
		who?: string;
		held?: boolean;
	}

	let { rules, mine, who, held = $bindable(false) }: Props = $props();
	const picture = $derived(rolePicture(rules, mine.role));
	const tap = $derived(preferences.current.tapToSee);
</script>

<HoldToSee
	bind:held
	label={who ? t('elections.holdOwnRole', { name: who }) : t('elections.holdRole')}
	tapLabel={who ? t('elections.tapOwnRole', { name: who }) : t('elections.tapRole')}
	preload={[picture]}
	testid="election-role"
>
	{#snippet face()}
		<PictureCard
			name={tap ? t('elections.pressToSee') : t('elections.holdToSee')}
			picture={pictureOf(rules, 'roleBack')}
			back
		/>
	{/snippet}
	<PictureCard name={roleName(rules, mine.role)} {picture} tone={sideOfRole(rules, mine.role)} />
</HoldToSee>
