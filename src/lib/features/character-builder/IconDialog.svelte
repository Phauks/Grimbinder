<script lang="ts">
	import { untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import EMOJI from '#lib/core/data/icon-emoji.json';
	import {
		FIRST_OWN_COLOUR,
		imageColourFor,
		MIN_STRENGTH,
		TEAM_COLOUR
	} from '#lib/core/data/image-colour.ts';
	import {
		defaultAlignment,
		emojiIcon,
		emojiOfIcon,
		teamTone,
		type Character
	} from '#lib/core/data/index.ts';
	import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
	import AbilityText from '#lib/features/characters/AbilityText.svelte';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import CharacterToken from '#lib/features/characters/CharacterToken.svelte';
	import { colouredPicture, readPixels } from '#lib/features/characters/colour-pixels.ts';
	import { FALLBACK_ICON_URL } from '#lib/features/characters/icon-url.ts';
	import { alignmentLabel } from '#lib/features/reference/game-words.svelte.ts';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { iconFallback } from '#lib/ui/token/icon-fallback.ts';
	import { afterPaint } from '#lib/ui/after-paint.ts';
	import { keptPicture } from '#lib/ui/kept-picture.ts';
	import { moreGlow } from '#lib/ui/more-glow.ts';
	import BottomSheet from '#lib/ui/primitives/BottomSheet.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ChoiceGroup from '#lib/ui/primitives/ChoiceGroup.svelte';
	import DeleteButton from '#lib/ui/primitives/DeleteButton.svelte';
	import Dialog from '#lib/ui/primitives/Dialog.svelte';
	import ModalActions from '#lib/ui/primitives/ModalActions.svelte';
	import NoneState from '#lib/ui/primitives/NoneState.svelte';
	import Tabs from '#lib/ui/primitives/Tabs.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import SettingColor from '#lib/ui/settings/SettingColor.svelte';
	import SettingSlider from '#lib/ui/settings/SettingSlider.svelte';
	import SettingToggle from '#lib/ui/settings/SettingToggle.svelte';
	import {
		colourOf,
		ICON_LOOKS,
		iconTeams,
		lookOf,
		type IconFields,
		type IconLook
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

	/** An uploaded picture, small enough for a script of them to fit in a room (256 KB). */
	const UPLOAD = { sides: [256, 192, 128, 96], most: 12_000, quality: 0.75 };
	const DISC_SIDE = 96;
	const EMOJI_NAMES = Object.values(EMOJI).flat();
	const emojiWords = (name: string) => name.replaceAll('-', ' ');
	const EMOJI_OPTIONS = EMOJI_NAMES.map((name) => ({ value: name, label: emojiWords(name) }));

	const wide = new MediaQuery('min-width: 56rem', true);

	type Source = 'emoji' | 'upload' | 'link';
	let source = $state<Source>('emoji');
	let image = $state('');
	let look = $state<IconLook>('none');
	let own = $state<string>(FIRST_OWN_COLOUR);
	let strength = $state(1);
	let plainNoTeam = $state(false);
	let find = $state('');
	let failed = $state(false);
	let input = $state<HTMLInputElement>();
	/**
	 * How many emoji are built: none until the window is up, so pressing Edit icon answers at
	 * once, then more as they are scrolled to (all 500 at once held a phone up for seconds).
	 */
	const EMOJI_STEP = 72;
	let built = $state(0);

	const isLink = (picture: string) => /^https?:/i.test(picture);

	$effect(() => {
		if (!open) return;
		untrack(() => {
			image = icon.image.trim();
			look = lookOf(icon.imageColour);
			own = look === 'own' ? icon.imageColour!.colour : FIRST_OWN_COLOUR;
			strength = icon.imageColour?.strength ?? 1;
			plainNoTeam = !!icon.imageColour?.noTeam;
			source = isLink(image) ? 'link' : image.startsWith('data:') ? 'upload' : 'emoji';
			find = '';
			built = 0;
			failed = false;
		});
		return afterPaint(() => (built = EMOJI_STEP));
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
	const shownLook = $derived(colourable ? look : 'none');
	const imageColour = $derived(colourOf(shownLook, own, strength, plainNoTeam));

	const shownTeams = $derived(iconTeams(character.type, ruleset));
	const toneOf = (team: (typeof shownTeams)[number]) => teamTone(team?.id, ruleset);
	/** One of them has no colour, so what an icon with no team shows can be chosen. */
	const teamless = $derived(shownTeams.some((team) => !toneOf(team)));

	/** Its other teams' pictures stay until it gets another icon or a colour. */
	const others = $derived(
		image === icon.image.trim() && !imageColour ? (icon.otherImages ?? []) : []
	);

	function shownFor(team: (typeof shownTeams)[number]): Character {
		const plain = { ...character, imageColour: undefined };
		if (!image) return { ...plain, image: undefined };
		if (!imageColour) return { ...plain, image: others.length ? [image, ...others] : image };
		// The last picture stays until the next is read, so the token never blinks.
		if (!read?.pixels) return { ...plain, image };
		const colour = imageColourFor(imageColour, team?.id, toneOf(team));
		if (!colour) return { ...plain, image };
		return { ...plain, image: colouredPicture(read.pixels, colour, imageColour.strength) };
	}
	const tokens = $derived(shownTeams.map((team) => ({ team, character: shownFor(team) })));

	/** As its type's own team sees it. */
	const usual = $derived(
		(tokens.find(({ team }) => team?.id === defaultAlignment(character.type, ruleset)) ?? tokens[0])
			.character
	);

	/** Each look's disc, at full strength; Team's is half one team's and half the other's. */
	const discs = $derived.by(() => {
		const small = colourable ? read?.small : undefined;
		const painted = (value: IconLook) => {
			const colour = colourOf(value, own, 1, plainNoTeam);
			if (!colour || !small) return image ? [image] : [];
			const shades = shownTeams
				.slice(-2)
				.map((team) => imageColourFor(colour, team?.id, toneOf(team)));
			return [...new Set(shades)].map((shade) => (shade ? colouredPicture(small, shade) : image));
		};
		return new Map(ICON_LOOKS.map((value) => [value, painted(value)]));
	});
	const looks = $derived(
		ICON_LOOKS.map((value) => ({ value, label: t(`character-builder.icon.look.${value}`) }))
	);

	const words = $derived(find.trim().toLowerCase());
	const found = $derived(
		words ? EMOJI_OPTIONS.filter((option) => option.label.includes(words)) : EMOJI_OPTIONS
	);

	function buildMore({ currentTarget: box }: { currentTarget: HTMLElement }) {
		if (built < found.length && box.scrollTop + 3 * box.clientHeight > box.scrollHeight)
			built += EMOJI_STEP;
	}

	async function picked(event: Event) {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (input) input.value = '';
		if (!file) return;
		failed = false;
		try {
			image = await keptPicture(file, UPLOAD);
		} catch {
			failed = true;
		}
	}

	/** The linked picture on show, copied, to be coloured on every device. */
	async function copied(pixels: ImageData): Promise<string> {
		const canvas = document.createElement('canvas');
		canvas.width = pixels.width;
		canvas.height = pixels.height;
		canvas.getContext('2d')!.putImageData(pixels, 0, 0);
		const file = await new Promise<Blob | null>((done) => canvas.toBlob(done));
		return keptPicture(file!, UPLOAD);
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
	<div class="tokens" data-testid="icon-tokens">
		{#each tokens as { team, character: shown }, i (i)}
			<figure>
				<CharacterToken
					character={shown}
					alignment={team?.id}
					size={wide.current && tokens.length < 3 ? 92 : 64}
				/>
				{#if team || tokens.length > 1}<figcaption>
						{team ? alignmentLabel(team.id, ruleset) : t('character-builder.icon.noTeam')}
					</figcaption>{/if}
			</figure>
		{/each}
	</div>
{/snippet}

{#snippet controls()}
	<div class="controls">
		<Tabs
			bind:value={source}
			steady
			dense
			label={t('character-builder.icon')}
			tabs={[
				{ value: 'emoji', label: t('character-builder.icon.emoji') },
				{ value: 'upload', label: t('character-builder.icon.upload') },
				{ value: 'link', label: t('character-builder.icon.link') }
			]}
		>
			{#snippet panel(from: Source)}
				<div class="panel">
					{#if from === 'emoji'}
						<TextField
							label={t('character-builder.icon.search')}
							hideLabel
							type="search"
							placeholder={t('character-builder.icon.search')}
							bind:value={find}
						/>
						<div class="grid" data-testid="icon-emoji" onscroll={buildMore} {@attach moreGlow}>
							{#if !found.length}<NoneState inline />{/if}
							{#if built}
								<ChoiceGroup
									label={t('character-builder.icon.emoji')}
									hideLabel
									layout="row"
									value={emojiOfIcon(image) ?? ''}
									options={found.slice(0, built)}
									onChange={(name) => (image = emojiIcon(name))}
								>
									{#snippet item(option)}<img
											class="emoji"
											src={emojiIcon(option.value)}
											alt={option.label}
											title={option.label}
											loading="lazy"
										/>{/snippet}
								</ChoiceGroup>
							{/if}
						</div>
					{:else if from === 'upload'}
						<Button icon="add" onclick={() => input?.click()}
							>{t('character-builder.icon.choose')}</Button
						>
						<input
							bind:this={input}
							class="file"
							type="file"
							accept="image/*"
							aria-label={t('character-builder.icon.choose')}
							onchange={picked}
						/>
						<p class="status" role="status">
							{failed ? t('character-builder.icon.unread') : ''}
						</p>
					{:else}
						<TextField
							label={t('character-builder.icon.address')}
							type="url"
							value={isLink(image) ? image : ''}
							oninput={(link) => (image = link.trim())}
							testid="icon-link"
						/>
						<p class="status" role="status">
							{isLink(image) && unreadable ? t('character-builder.icon.uncolourable') : ''}
						</p>
					{/if}
				</div>
			{/snippet}
		</Tabs>
		<div class="looks">
			<ChoiceGroup
				label={t('character-builder.icon.colour')}
				layout="row"
				value={shownLook}
				options={looks}
				disabled={!colourable}
				onChange={(value) => (look = value)}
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
			<SettingToggle
				label={t('character-builder.icon.plainNoTeam')}
				checked={plainNoTeam}
				disabled={shownLook !== TEAM_COLOUR || !teamless}
				onChange={(on) => (plainNoTeam = on)}
			/>
			<SettingSlider
				label={t('character-builder.icon.strength')}
				value={strength}
				min={MIN_STRENGTH}
				max={1}
				step={0.05}
				defaultValue={1}
				disabled={shownLook === 'none'}
				onChange={(value) => (strength = Math.round(value * 100) / 100)}
			/>
			<SettingColor
				label={t('character-builder.icon.own')}
				value={own}
				custom={own !== FIRST_OWN_COLOUR}
				disabled={shownLook !== 'own'}
				onChange={(value) => (own = value.toLowerCase())}
				onReset={() => (own = FIRST_OWN_COLOUR)}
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
		justify-content: center;
		gap: var(--space-4);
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
	.panel {
		display: grid;
		gap: var(--space-2);
		align-content: start;
	}
	.grid {
		height: calc(3.5 * var(--tap-target));
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: calc(0.25 * var(--u));
	}
	.grid :global([data-scope='radio-group'] .options) {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(var(--tap-target), 1fr));
		gap: var(--space-1);
	}
	/* Two rows and a half on a phone, so the whole window fits its screen. */
	@media (max-width: 40rem) {
		.grid {
			height: calc(2.6 * var(--tap-target));
		}
	}
	.emoji {
		display: block;
		width: 1.75em;
		height: 1.75em;
		margin: auto;
	}
	.file {
		display: none;
	}
	/* A line kept for it, so a message never moves what is under it. */
	.status {
		min-height: 2lh;
		margin: 0;
		color: var(--evil-text);
		font-size: 0.85rem;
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
