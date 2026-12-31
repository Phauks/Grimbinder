import { FONTS, fontStack } from '#lib/ui/fonts/catalogue.ts';
import { useLettering } from '#lib/ui/fonts/lettering.svelte.ts';
import type { LookAttributes } from '#lib/ui/primitives/overlay-look.ts';
import { ledgerMaterials, ledgerPage } from '#lib/ui/themes/ledger/theme.ts';

/** The tokens on the page keep the faces the app's theme gives them. */
const SEATS = { '--seat-face': 'inherit', '--seat-rim': 'inherit', '--seat-color': 'inherit' };

/**
 * The look of a game's sidebar and the panels taken out of it: an old ledger, in every theme
 * (Trevor, 2026-12-31). Its colours and materials are the ledger's (themes/ledger), its shape is
 * book.css, and its headings are in the saloon lettering a script's name has, or in the headings
 * font when someone chose one.
 */
export function bookLook(): { readonly current: LookAttributes } {
	const lettering = useLettering(() => '');
	const style = $derived(
		Object.entries({
			...ledgerPage,
			...ledgerMaterials,
			...SEATS,
			'--book-lettering': fontStack(lettering.font),
			'--book-lettering-weight': FONTS[lettering.font].displayWeight
		})
			.map(([name, value]) => `${name}: ${value}`)
			.join('; ')
	);
	return {
		get current() {
			return { style, 'data-board-colours': true, 'data-color-scheme': 'light' } as const;
		}
	};
}
