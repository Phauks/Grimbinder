<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { FontId } from '#lib/core/data/fonts.ts';
	import {
		FONT_ROLE_INFO,
		FONT_ROLES,
		fontVariable,
		fontWeightVariable,
		type FontRole
	} from '#lib/ui/fonts/catalogue.ts';
	import FontSelect from '#lib/ui/fonts/FontSelect.svelte';
	import { madeFonts } from '#lib/ui/fonts/made-fonts.svelte.ts';
	import { preferences } from '#lib/ui/preferences.svelte.ts';
	import { resolveFonts } from '#lib/ui/preferences.ts';

	interface Props {
		/**
		 * The roles to list. Character names and Reminder tokens sit with their token
		 * previews in Tokens (Trevor, 2026-10-18); Text lists the rest.
		 */
		roles?: readonly FontRole[];
		testid?: string;
	}

	let { roles = FONT_ROLES, testid = 'font-preview' }: Props = $props();
	const id = $props.id();
	/** What each part shows with nothing picked. */
	const inherited = $derived(
		resolveFonts({ ...preferences.current, fonts: {} }, preferences.theme, madeFonts.current)
	);
	const fromScript = (role: FontRole) =>
		inherited[role] !== preferences.theme.fonts[role] && !!madeFonts.current;

	/** A font picked here stays, even the theme's own; "Theme's font" goes back to the theme's. */
	function choose(role: FontRole, font: FontId | undefined) {
		const next = { ...preferences.current.fonts, [role]: font };
		if (!font) delete next[role];
		preferences.update({ fonts: next });
	}
</script>

<!-- One line per role: its name, a sample in the applied font and the font's drop-down, side
     by side to save space; with each sample beside its own choice nothing needs pinning to
     the top (Trevor, 2026-10-18). The sample cuts off with "…", so a font change moves nothing. -->
<div class="fonts" data-setting data-testid={testid}>
	<dl>
		{#each roles as role (role)}
			<div
				class="line"
				data-setting
				data-role={role}
				data-search-label={FONT_ROLE_INFO[role].label}
			>
				<dt id="{id}-{role}">{FONT_ROLE_INFO[role].label}</dt>
				<dd
					class="sample"
					style:font-family="var({fontVariable(role)})"
					style:font-weight={FONT_ROLE_INFO[role].length === 'short'
						? `var(${fontWeightVariable(role)})`
						: undefined}
				>
					{FONT_ROLE_INFO[role].sample}
				</dd>
				<dd class="pick">
					<FontSelect
						label={FONT_ROLE_INFO[role].label}
						labelledBy="{id}-{role}"
						{role}
						value={preferences.current.fonts[role]}
						none={t(fromScript(role) ? 'settings.fontScript' : 'settings.fontTheme')}
						inherited={inherited[role]}
						onChange={(font) => choose(role, font)}
					/>
				</dd>
			</div>
		{/each}
	</dl>
</div>

<style>
	/* Each font is a setting like any other: a line between them and under the last
	   (Trevor, 2026-10-24). */
	dl {
		margin: 0;
	}
	.line {
		padding-block: var(--space-2);
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr) minmax(0, 1.3fr);
		align-items: center;
		gap: var(--space-2);
	}
	/* The same name as every other setting (Trevor, 2026-10-24). */
	dt {
		font-family: var(--font-control);
		font-weight: var(--font-control-weight);
		color: var(--heading);
		letter-spacing: 0.03em;
		overflow-wrap: anywhere;
	}
	dd {
		margin: 0;
		min-width: 0;
	}
	.sample {
		/* Reserved height: a taller or wider font never pushes the other lines. */
		height: 1.6em;
		overflow: hidden;
		line-height: 1.6;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
</style>
