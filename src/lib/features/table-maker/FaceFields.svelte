<script lang="ts">
	import { MAX_ABOUT, MAX_NAME_WORDS, type PieceFace } from '#lib/core/open-table/pieces.ts';
	import PieceColour from '#lib/features/open-table/PieceColour.svelte';
	import { t } from '#lib/i18n/locale.svelte.ts';
	import IconButton from '#lib/ui/primitives/IconButton.svelte';
	import TextField from '#lib/ui/primitives/TextField.svelte';
	import { toast } from '#lib/ui/primitives/toaster.ts';
	import { keepPicture, wordsFrom } from './pick-pictures.ts';
	import PickPictures from './PickPictures.svelte';

	/** What is on one side of a piece: its words and its colour. */
	interface Props {
		face: PieceFace;
		/** `field` names what is being written, so Undo takes back more than a letter. */
		onChange: (face: PieceFace, field: string) => void;
		/** It may have no colour: a card's back then has the app's own pattern. */
		clearable?: boolean;
		label?: string;
		testid: string;
	}
	let { face, onChange, clearable = false, label, testid }: Props = $props();

	async function setPicture([file]: File[]) {
		try {
			const picture = { file: await keepPicture(file!) };
			onChange({ ...face, words: face.words || wordsFrom(file!), picture }, 'picture');
		} catch {
			toast(t('table-maker.notPicture', { count: 1 }));
		}
	}
	function setColour(colour: string | undefined) {
		// Ink belongs to the colour it was picked for.
		const { ink: _ink, colour: _colour, ...rest } = face;
		void [_ink, _colour];
		onChange({ ...rest, ...(colour ? { colour } : {}) }, 'colour');
	}
</script>

<TextField
	label={label ?? t(face.picture ? 'table-maker.name' : 'open-table.words')}
	value={face.words ?? ''}
	maxlength={MAX_NAME_WORDS}
	oninput={(words) => onChange({ ...face, words }, 'words')}
	{testid}
/>
{#if !clearable}
	<TextField
		label={t('table-maker.text')}
		multiline
		rows={2}
		value={face.about ?? ''}
		maxlength={MAX_ABOUT}
		oninput={(about) => onChange({ ...face, about: about || undefined }, 'about')}
		testid={`${testid}-about`}
	/>
{/if}
<div class="picture">
	<PickPictures
		label={t(face.picture ? 'table-maker.changePicture' : 'table-maker.addPicture')}
		onPick={setPicture}
		testid={testid && `${testid}-picture`}
	/>
	<IconButton
		icon="close"
		label={t('table-maker.removePicture')}
		disabled={!face.picture}
		onclick={() => {
			const { picture: _picture, ...rest } = face;
			void _picture;
			onChange(rest, 'picture');
		}}
	/>
</div>
<!-- A picture covers it, so it is off rather than gone. -->
<PieceColour value={face.colour} onChange={setColour} {clearable} disabled={!!face.picture} />

<style>
	.picture {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
</style>
