<script lang="ts">
	import { untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { FIRST_OWN_COLOUR, imageColourFor, MIN_STRENGTH } from '#lib/core/data/image-colour.ts';
	import { defaultAlignment, type Character } from '#lib/core/data/index.ts';
	import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
	import AbilityText from '#lib/features/characters/AbilityText.svelte';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import CharacterToken from '#lib/features/characters/CharacterToken.svelte';
	import { colouredPicture, readPixels } from '#lib/features/characters/colour-pixels.ts';
	import { FALLBACK_ICON_URL } from '#lib/features/characters/icon-url.ts';
	import { alignmentLabel } from '#lib/features/reference/game-words.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { iconFallback } from '#lib/ui/token/icon-fallback.ts';
	import PictureSource from '#lib/ui/builder/PictureSource.svelte';
	import { KEPT_ICON } from '#lib/ui/kept-icon.ts';
	import { keptPicture } from '#lib/ui/kept-picture.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import SettingColor from '#lib/ui/settings/SettingColor.svelte';
	import SettingSlider from '#lib/ui/settings/SettingSlider.svelte';
	import {
		colourFrom,
		ICON_LOOKS,
		iconTeams,
		picksFrom,
		shadeOf,
		type IconFields,
		type IconLook,
		type IconPick,
		type IconTeam
	} from './icon-draft.ts';

	/**
	 * A character's icon: an emoji, an uploaded picture or a link, then the colour it is shown in
	 * (Trevor, 2026-12-24: "filters so we make icons blue/red/other"), with its token on each team
	 * always in view. A window on a computer, a sheet on a phone. Confirm hands the icon back;
	 * nothing changes before that.
	 *
	 * A linked picture is copied into the character once it is coloured, as a device can only
	 * colour one it can read; one whose site doesn't allow that keeps its own colours.
	 */
	interface Props {
		open?: boolean;
		character: Character;
		icon: IconFields;
		ruleset: Ruleset;
		onchange: (icon: IconFields) => void;
	}

	let { open = $bindable(false), character, icon, ruleset, onchange }: Props = $props();

	const DISC_SIDE = 96;

	const wide = new MediaQuery('min-width: 56rem', true);

	let image = $state('');
	const shownTeams = $derived(iconTeams(character.type, ruleset));
	/** Each team's colour, in the teams' order. */
	let picks = $state<IconPick[]>([]);
	/** Whose colour is being chosen: every team's, or one's, by its place. */
	const ALL = 'all';
	let target = $state(ALL);
	let strength = $state(1);

	const isLink = (picture: string) => /^https?:/i.test(picture);

	$effect(() => {
		if (!open) return;
		untrack(() => {
			image = icon.image.trim();
			picks = picksFrom(icon.imageColour, shownTeams);
			target = ALL;
			strength = icon.imageColour?.strength ?? 1;
		});
	});

	/** The picture's pixels, whole and small, once read; none when it can't be. */
	let read = $state.raw<{ image: string; pixels?: ImageData; small?: ImageData }>();
	$effect(() => {
		const from = image;
		if (!open || !from) return;
		let current = true;
		const timer = setTimeout(
			async () => {
				const [pixels, small] = await Promise.all([readPixels(from), readPixels(from, DISC_SIDE)]);
				if (current) read = { image: from, pixels, small };
			},
			// A link is read once it has been typed.
			isLink(from) ? 400 : 0
		);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	});
	/** The picture on show was looked at and can't be coloured. */
	const unreadable = $derived(!!image && read?.image === image && !read.pixels);
	const colourable = $derived(!!image && !unreadable);
	/** The colour in effect: none while the picture can't be coloured, the choice kept. */
	const imageColour = $derived(colourable ? colourFrom(picks, shownTeams, strength) : undefined);

	/** The picks of whoever is chosen, and their one look: none when all teams are and differ. */
	const chosen = $derived(target === ALL ? picks : picks.slice(+target, +target + 1));
	const shownLook = $derived.by((): IconLook | '' => {
		if (!colourable) return 'none';
		const [first, ...rest] = chosen;
		if (!first) return 'none';
		return rest.every((pick) => shadeOf(pick) === shadeOf(first)) ? first.look : '';
	});
	const own = $derived(chosen[0]?.own ?? FIRST_OWN_COLOUR);
	function choose(change: Partial<IconPick>) {
		picks = picks.map((pick, i) =>
			target === ALL || +target === i ? { ...pick, ...change } : pick
		);
	}

	/** Its other teams' pictures stay until it gets another icon or a colour. */
	const others = $derived(
		image === icon.image.trim() && !imageColour ? (icon.otherImages ?? []) : []
	);

	function shownFor({ id, tone }: IconTeam): Character {
		const plain = { ...character, imageColour: undefined };
		if (!image) return { ...plain, image: undefined };
		if (!imageColour) return { ...plain, image: others.length ? [image, ...others] : image };
		// The last picture stays until the next is read, so the token never blinks.
		if (!read?.pixels) return { ...plain, image };
		const colour = imageColourFor(imageColour, id, tone);
		if (!colour) return { ...plain, image };
		return { ...plain, image: colouredPicture(read.pixels, colour, imageColour.strength) };
	}
	const tokens = $derived(shownTeams.map((team) => ({ team, character: shownFor(team) })));

	/** Too many teams for a phone's row at full size, so they are smaller. */
	const many = $derived(!wide.current && tokens.length > 4);

	/** As its type's own team sees it. */
	const usual = $derived(
		(tokens.find(({ team }) => team.id === defaultAlignment(character.type, ruleset)) ?? tokens[0])
			.character
	);

	/** Each look's disc, at full strength; Team's is half one team's and half another's for all. */
	const discs = $derived.by(() => {
		const small = colourable ? read?.small : undefined;
		const teams =
			target === ALL
				? shownTeams.filter(({ id }) => id !== undefined || shownTeams.length === 1).slice(0, 2)
				: [shownTeams[+target]];
		const painted = (look: IconLook) => {
			if (look === 'none' || !small) return image ? [image] : [];
			const colour = { colour: shadeOf({ look, own }) };
			const shades = teams.map(({ id, tone }) => imageColourFor(colour, id, tone)!);
			return [...new Set(shades)].map((shade) => colouredPicture(small, shade));
		};
		return new Map(ICON_LOOKS.map((look) => [look, painted(look)]));
	});
	const teamName = ({ id }: IconTeam) =>
		id === undefined ? t('character-builder.icon.noTeam') : alignmentLabel(id, ruleset);
	const targets = $derived([
		{ value: ALL, label: t('character-builder.icon.allTeams') },
		...shownTeams.map((team, i) => ({ value: `${i}`, label: teamName(team) }))
	]);
	const looks = $derived(
		ICON_LOOKS.map((value) => ({ value, label: t(`character-builder.icon.look.${value}`) }))
	);

	/** The linked picture on show, copied, to be coloured on every device. */
	async function copied(pixels: ImageData): Promise<string> {
		const canvas = document.createElement('canvas');
		canvas.width = pixels.width;
		canvas.height = pixels.height;
		canvas.getContext('2d')!.putImageData(pixels, 0, 0);
		const file = await new Promise<Blob | null>((done) => canvas.toBlob(done));
		return keptPicture(file!, KEPT_ICON);
	}

	async function confirm() {
		const from = image;
		const kept = others;
		let colour = imageColour;
		let copy = from;
		if (colour && isLink(from)) {
			// Pressed before the link was read: read it now, as only a copy can be coloured.
			const pixels = read?.image === from ? read.pixels : await readPixels(from);
			if (pixels) copy = await copied(pixels);
			else colour = undefined;
		}
		onchange({
			image: copy,
			...(kept.length ? { otherImages: kept } : {}),
			...(colour ? { imageColour: colour } : {})
		});
		open = false;
	}
</script>

{#snippet preview()}
	<div class="tokens" class:many data-testid="icon-tokens">
		{#each tokens as { team, character: shown }, i (i)}
			<figure>
				<CharacterToken
					character={shown}
					alignment={team.id}
					size={many ? 52 : wide.current && tokens.length < 3 ? 92 : 64}
				/>
				{#if team.id !== undefined || tokens.length > 1}<figcaption>
						{teamName(team)}
					</figcaption>{/if}
			</figure>
		{/each}
	</div>
{/snippet}

{#snippet controls()}
	<div class="controls">
		<PictureSource
			bind:image
			from={icon.image}
			{open}
			linkProblem={unreadable ? t('character-builder.icon.uncolourable') : ''}
		/>
		{#if shownTeams.length > 1}
			<!-- Whose colour, then the colour (Trevor picked it 2026-12-25). -->
			<ChoiceGroup
				label={t('character-builder.icon.colourFor')}
				layout="row"
				value={target}
				options={targets}
				disabled={!colourable}
				onChange={(value) => (target = value)}
				testid="icon-teams"
			/>
		{/if}
		<div class="looks">
			<ChoiceGroup
				label={t('character-builder.icon.colour')}
				hideLabel={shownTeams.length > 1}
				layout="row"
				value={shownLook as IconLook}
				options={looks}
				disabled={!colourable}
				onChange={(look) => choose({ look, own })}
				testid="icon-looks"
			>
				{#snippet item(option)}
					<span class="look">
						<span class="disc"
							>{#each discs.get(option.value) ?? [] as src, i (i)}<img
									{src}
									alt=""
									referrerpolicy="no-referrer"
									{@attach iconFallback(FALLBACK_ICON_URL)}
								/>{/each}</span
						>
						<span>{option.label}</span>
					</span>
				{/snippet}
			</ChoiceGroup>
		</div>
		<div>
			<SettingSlider
				label={t('character-builder.icon.strength')}
				value={strength}
				min={MIN_STRENGTH}
				max={1}
				step={0.05}
				defaultValue={1}
				disabled={!imageColour}
				onChange={(value) => (strength = Math.round(value * 100) / 100)}
			/>
			<SettingColor
				label={t('character-builder.icon.own')}
				value={own}
				custom={own !== FIRST_OWN_COLOUR}
				disabled={shownLook !== 'own'}
				onChange={(value) => choose({ own: value.toLowerCase() })}
				onReset={() => choose({ own: FIRST_OWN_COLOUR })}
			/>
		</div>
	</div>
{/snippet}

{#snippet actions()}
	<ModalActions onCancel={() => (open = false)} onConfirm={confirm}>
		{#snippet start()}<DeleteButton
				label={t('character-builder.icon.remove')}
				disabled={!image}
				onclick={() => (image = '')}
			/>{/snippet}
	</ModalActions>
{/snippet}

{#snippet beside()}
	<div class="beside">
		{@render preview()}
		<!-- As it will read on a script, as in the builder's own preview. -->
		<CharacterPiece template="row" character={usual}
			>{#snippet abilityText()}{#if character.ability}<AbilityText
						text={character.ability}
					/>{:else}<NoneState inline />{/if}{/snippet}</CharacterPiece
		>
	</div>
{/snippet}

{#if wide.current}
	<Dialog
		bind:open
		title={t('character-builder.icon')}
		size="wide"
		asideColumn="minmax(0, 1fr)"
		aside={beside}
		{actions}
	>
		{@render controls()}
	</Dialog>
{:else}
	<BottomSheet bind:open title={t('character-builder.icon')}>
		<div class="pinned">{@render preview()}</div>
		{@render controls()}
		{@render actions()}
	</BottomSheet>
{/if}

<style>
	.beside {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
	.tokens {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-3) var(--space-4);
	}
	figure {
		display: grid;
		justify-items: center;
		gap: var(--space-1);
		margin: 0;
	}
	figcaption {
		color: var(--on-surface-muted);
		font-size: 0.85rem;
	}
	.many {
		gap: var(--space-2) var(--space-1);
	}
	.many figcaption {
		font-size: 0.75rem;
	}
	/* On a phone the tokens stay at the top while the rest scrolls under them. */
	.pinned {
		position: sticky;
		top: calc(-1 * var(--space-1));
		z-index: var(--z-pinned-top);
		padding-block: var(--space-1) var(--space-2);
		background: var(--sheet-background);
	}
	.controls {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
		container-type: inline-size;
	}
	.looks.looks :global([data-scope='radio-group'] .options) {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: var(--space-2) 0;
	}
	@container (min-width: 27rem) {
		.looks.looks :global([data-scope='radio-group'] .options) {
			grid-template-columns: repeat(9, minmax(0, 1fr));
		}
	}
	/* The ring round a disc shows the choice, in place of a box round it and its name. */
	.looks.looks :global([data-scope='radio-group'] [data-part='item']) {
		min-width: 0;
		padding: var(--space-1) 0;
		border-color: transparent;
		background: none;
		box-shadow: none;
	}
	.looks :global([data-state='checked'] .disc) {
		outline: calc(0.15 * var(--u)) solid var(--heading);
		outline-offset: calc(0.1 * var(--u));
	}
	.look {
		display: grid;
		justify-items: center;
		gap: var(--space-1);
		font-size: 0.75rem;
		white-space: nowrap;
	}
	.disc {
		position: relative;
		width: calc(2.6 * var(--u));
		height: calc(2.6 * var(--u));
		border-radius: 50%;
		background: var(--token-face);
	}
	.disc img {
		position: absolute;
		inset: 14%;
		width: 72%;
		height: 72%;
		object-fit: contain;
	}
	.disc img:nth-child(2) {
		clip-path: inset(0 0 0 50%);
	}
	.disc img:first-child:nth-last-child(2) {
		clip-path: inset(0 50% 0 0);
	}
</style>
