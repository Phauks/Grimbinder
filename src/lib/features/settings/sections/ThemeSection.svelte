<script lang="ts">
	import { intl, t } from '#lib/i18n/locale.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { DEFAULT_PREFERENCES } from '#lib/ui/preferences.ts';
	import SettingCollapsible from '#lib/ui/settings/SettingCollapsible.svelte';
	import SettingChoice from '#lib/ui/settings/SettingChoice.svelte';
	import SettingColor from '#lib/ui/settings/SettingColor.svelte';
	import {
		COLOR_GROUPS,
		colorFor,
		contrastWarnings,
		themeColor,
		type ColorGroup,
		type ColorToken
	} from '#lib/ui/themes/colors.ts';
	import { allThemes, themeById } from '#lib/ui/themes/library-themes.svelte.ts';
	import SaveThemeDialog from '#lib/features/themes/SaveThemeDialog.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
	import AnimationsSetting from '../AnimationsSetting.svelte';
	import SettingHeading from '#lib/ui/settings/SettingHeading.svelte';
	import SettingRow from '#lib/ui/settings/SettingRow.svelte';

	interface Props {
		/**
		 * Each colour group under a plain heading, not its own fold: inside a band of the game
		 * pane's Theme, only the band folds (Trevor, 2026-11-18).
		 */
		flat?: boolean;
	}

	let { flat = false }: Props = $props();

	const theme = $derived(preferences.theme);
	const colors = $derived(preferences.current.colors);
	const groups = Object.entries(COLOR_GROUPS) as [ColorGroup, readonly ColorToken[]][];
	const name = (token: ColorToken) => t(`settings.color.${token.slice(2)}` as PlainMessageKey);

	let saving = $state(false);

	function setColor(token: ColorToken, value: string | undefined) {
		const next = { ...colors };
		if (value === undefined) delete next[token];
		else next[token] = value;
		preferences.update({ colors: next });
	}

	function warnings(token: ColorToken): string[] {
		return contrastWarnings(theme, colors, token).map((w) =>
			t('settings.colorContrastPair', {
				text: name(w.text),
				background: name(w.background),
				ratio: intl.number(w.ratio, { maximumFractionDigits: 1 })
			})
		);
	}
</script>

<!-- Theme (Trevor, 2026-10-18): a theme fills every colour; any colour can then be the
     person's own, with a reset back to the theme's. Low contrast warns and never blocks. -->
<SettingChoice
	label={t('settings.theme')}
	value={theme.id}
	defaultValue={DEFAULT_PREFERENCES.themeId}
	options={allThemes().map((option) => ({ value: option.id, label: option.name }))}
	onChange={(themeId) => preferences.update({ themeId })}
>
	{#snippet item(option)}
		{@const look = themeById(option.value)}
		<span class="theme">
			<span
				class="swatch"
				aria-hidden="true"
				style:--swatch-surface={themeColor(look, '--surface')}
				style:--swatch-glow={themeColor(look, '--surface-glow')}
				style:--swatch-accent={themeColor(look, '--accent')}
			></span>
			{option.label}
		</span>
	{/snippet}
</SettingChoice>
<!-- The colours changed below, kept as a theme in the Library, from where it can be shared
     (Trevor, 2026-12-22). In place but disabled until one is changed. -->
<SettingRow label={t('themes.yours')}>
	{#snippet control()}
		<Button
			icon="appearance"
			disabled={Object.keys(colors).length === 0}
			onclick={() => (saving = true)}
		>
			{t('themes.save')}
		</Button>
	{/snippet}
</SettingRow>
<SaveThemeDialog bind:open={saving} />
<AnimationsSetting />
{#each groups as [group, tokens] (group)}
	{#if flat}
		<SettingHeading title={t(`settings.colorGroup.${group}`)} />
		{#each tokens as token (token)}{@render colour(token)}{/each}
	{:else}
		<SettingCollapsible
			title={t(`settings.colorGroup.${group}`)}
			storageKey="settings-colors-{group}"
			defaultOpen={false}
		>
			{#each tokens as token (token)}{@render colour(token)}{/each}
		</SettingCollapsible>
	{/if}
{/each}

{#snippet colour(token: ColorToken)}
	<SettingColor
		label={name(token)}
		value={colorFor(theme, colors, token)}
		custom={token in colors}
		warnings={warnings(token)}
		onChange={(value) => setColor(token, value)}
		onReset={() => setColor(token, undefined)}
	/>
{/snippet}

<style>
	.theme {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	/* The theme's table with its main colour on it, so it is known before it is picked. */
	.swatch {
		flex: none;
		width: 1.5em;
		height: 1.5em;
		border: var(--card-border);
		border-radius: 50%;
		background: radial-gradient(
			circle,
			var(--swatch-accent) 32%,
			var(--swatch-glow) 34%,
			var(--swatch-surface) 100%
		);
	}
</style>
