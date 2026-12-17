<script lang="ts">
	import { t } from '#lib/i18n/locale.svelte.ts';
	import type { Alignment, Character } from '#lib/core/data/index.ts';
	import { describeLeaves, type LeafMarks } from '#lib/ui/token/leaves.ts';
	import TokenFace from '#lib/ui/token/TokenFace.svelte';
	import { ownReminders } from '#lib/core/rules/reminders/own-reminders.ts';
	import { FALLBACK_ICON_URL, iconUrl } from './icon-url.ts';

	/**
	 * Below this size a token is an icon in a list, with its name printed beside it, so the
	 * name on the token is left off unless asked for.
	 */
	const NAME_MIN_SIZE = 56;

	interface Props {
		character: Character;
		/** Which icon to show; defaults from the character type. */
		alignment?: Alignment;
		/** Fixed size in px. */
		size?: number;
		/**
		 * Writes the character's name on the token: always on grimoire tokens, now that the icon
		 * is an emoji (Trevor, 2026-12-17: "characters on the grim need to have the name of the
		 * character on the token, not just the icon"). By default only tokens big enough to read it.
		 */
		showName?: boolean;
		/** Night order numbers for the side leaves' badges (Theme > Board and Character tokens). */
		nightNumbers?: { first?: number; other?: number };
	}

	let { character, alignment, size = 56, showName, nightNumbers }: Props = $props();

	const named = $derived(showName ?? size >= NAME_MIN_SIZE);

	// Its own reminders only: the Hermit's stand-in 1, 2 and 3 are never used (own-reminders.ts).
	const own = $derived(ownReminders(character));
	const leaves = $derived<LeafMarks>({
		firstNight: character.firstNightReminder !== undefined || character.firstNight !== undefined,
		otherNight: character.otherNightReminder !== undefined || character.otherNight !== undefined,
		reminders: own.reminders.length + own.remindersGlobal.length,
		setup: character.setup
	});
	const src = $derived(iconUrl(character, alignment));
	const fallback = FALLBACK_ICON_URL;
	/* eslint-disable grim/names-as-badges -- the token's accessible name */
	const marks = $derived(
		[
			describeLeaves(leaves),
			leaves.firstNight && nightNumbers?.first !== undefined
				? t('characters.marks.firstNumber', { number: nightNumbers.first })
				: '',
			leaves.otherNight && nightNumbers?.other !== undefined
				? t('characters.marks.otherNumber', { number: nightNumbers.other })
				: ''
		]
			.filter(Boolean)
			.join(', ')
	);
	const label = $derived(
		marks
			? t('characters.tokenMarks', { name: character.name, marks })
			: t('characters.token', { name: character.name })
	);
	/* eslint-enable grim/names-as-badges */
</script>

<!-- The character token with its leaves (first night, other nights, reminders, setup). -->
<!-- eslint-disable grim/names-as-badges -- the name printed on its own token (Theme > Character tokens) -->
<TokenFace
	{src}
	{fallback}
	{label}
	{leaves}
	{size}
	{nightNumbers}
	name={named ? character.name : undefined}
/>
<!-- eslint-enable grim/names-as-badges -->
