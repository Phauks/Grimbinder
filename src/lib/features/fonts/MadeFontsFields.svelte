<script lang="ts">
	import {
		MADE_FONT_ROLES,
		type FontId,
		type MadeFontRole,
		type MadeFonts
	} from '#lib/core/data/fonts.ts';
	import type { Character } from '#lib/core/data/types.ts';
	import CharacterPiece from '#lib/features/characters/CharacterPiece.svelte';
	import CharacterToken from '#lib/features/characters/CharacterToken.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import { FONTS, fontStack, fontVariables } from '#lib/ui/fonts/catalogue.ts';
	import FontSelect from '#lib/ui/fonts/FontSelect.svelte';
	import Select from '#lib/ui/primitives/Select.svelte';
	import { FONT_STYLES, styleOf } from './font-styles.ts';

	/**
	 * The fonts a creator gives what they make: a style fills every part, then any part can be
	 * changed (Trevor picked this, 2026-12-22), with the result above them.
	 */
	interface Props {
		fonts: MadeFonts;
		/** The made thing's name, set in its Titles font. */
		title: string;
		/** Its characters; the first one shows, so on a phone the choices stay in view under it. */
		characters: readonly Character[];
		onChange: (fonts: MadeFonts) => void;
	}

	let { fonts, title, characters, onChange }: Props = $props();
	const id = $props.id();

	const MIX = 'mix';
	const LABELS = {
		heading: 'fonts.heading',
		character: 'fonts.character',
		ability: 'fonts.ability'
	} as const satisfies Record<MadeFontRole, string>;

	const style = $derived(styleOf(fonts));
	const styleOptions = $derived([
		...FONT_STYLES.map((s) => ({ value: s.id, label: t(s.label) })),
		...(style ? [] : [{ value: MIX, label: t('fonts.style.mix'), disabled: true }])
	]);
	const titleFont = (value: string): FontId | undefined =>
		FONT_STYLES.find((s) => s.id === value)?.fonts.heading;

	function setStyle(value: string) {
		const chosen = FONT_STYLES.find((s) => s.id === value);
		if (chosen) onChange({ ...chosen.fonts });
	}
	function setPart(role: MadeFontRole, font: FontId | undefined) {
		const next = { ...fonts, [role]: font };
		if (!font) delete next[role];
		onChange(next);
	}
	const preview = $derived(
		Object.entries(fontVariables(fonts))
			.map(([name, value]) => `${name}: ${value}`)
			.join('; ')
	);
</script>

<div class="fonts">
	<figure style={preview} aria-label={t('fonts.preview')} data-testid="fonts-preview">
		<div class="words">
			<p class="title">{title}</p>
			{#if characters[0]}<CharacterPiece template="row" character={characters[0]} />{/if}
		</div>
		{#if characters[0]}<CharacterToken character={characters[0]} size={104} />{/if}
	</figure>
	<div class="pick lead">
		<span id="{id}-style">{t('fonts.style')}</span>
		<Select
			label={t('fonts.style')}
			labelledBy="{id}-style"
			value={style?.id ?? MIX}
			options={styleOptions}
			onChange={setStyle}
		>
			{#snippet item(option)}
				{@const font = titleFont(option.value)}
				<span
					class="style"
					style:font-family={font && fontStack(font)}
					style:font-weight={font && FONTS[font].displayWeight}>{option.label}</span
				>
			{/snippet}
		</Select>
	</div>
	{#each MADE_FONT_ROLES as role (role)}
		<div class="pick">
			<span id="{id}-{role}">{t(LABELS[role])}</span>
			<FontSelect
				label={t(LABELS[role])}
				labelledBy="{id}-{role}"
				{role}
				value={fonts[role]}
				none={t('fonts.reader')}
				onChange={(font) => setPart(role, font)}
			/>
		</div>
	{/each}
	<p class="note">{t('fonts.note')}</p>
</div>

<style>
	.fonts {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}
	figure {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		margin: 0;
		padding: var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--card-radius);
		background: var(--surface);
	}
	.words {
		flex: 1;
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}
	/* The name is what the preview is for, so on a phone a homebrew tag never cuts it short. */
	.words :global([data-testid='custom-tag']) {
		display: none;
	}
	.title {
		margin: 0;
		font-family: var(--font-heading);
		font-size: 1.5rem;
		font-weight: var(--font-heading-weight);
		line-height: calc(1.2 * var(--line-spacing));
		color: var(--heading);
		overflow-wrap: anywhere;
	}
	.pick {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
		align-items: center;
		gap: var(--space-3);
	}
	.lead {
		padding-block: var(--space-1) var(--space-3);
		border-bottom: 1px solid var(--border);
	}
	.pick > span {
		font-family: var(--font-control);
		font-weight: var(--font-control-weight);
		color: var(--heading);
	}
	.style {
		font-size: 1.1rem;
	}
	.note {
		margin: 0;
		font-size: 0.9rem;
		color: var(--on-surface-muted);
	}
</style>
