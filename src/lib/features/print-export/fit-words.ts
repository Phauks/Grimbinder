import { largestFit } from '#lib/ui/largest-fit.ts';

/** Words on a card that grow or shrink to fill their box, again once the fonts are in. */
export const fitWords =
	({ min, max }: { min: number; max: number }) =>
	(box: HTMLElement): void => {
		const fits = () => box.scrollHeight <= box.clientHeight && box.scrollWidth <= box.clientWidth;
		const fit = () => {
			const apply = (points: number) => (box.style.fontSize = `${points}pt`);
			apply(
				largestFit(
					(points) => {
						apply(points);
						return fits();
					},
					{ min, max }
				)
			);
			// Read when the card is pictured: words that had to be cut off are told to the person.
			box.toggleAttribute('data-words-cut', !fits());
		};
		fit();
		void document.fonts?.ready.then(fit);
	};
