import type { Attachment } from 'svelte/attachments';

interface OneRowParts {
	/** The title, measured on one line at its full size (before fitWords shrinks it). */
	title: () => HTMLElement | null | undefined;
	/** The buttons beside it, each an icon button. */
	actions: () => HTMLElement | null | undefined;
	/** Anything else on the row with the title (the room kept for the hamburger, Close). */
	others?: () => (HTMLElement | null | undefined)[];
	/**
	 * How many buttons the row keeps room for, shown or not, so a button that appears later
	 * (Message, once the phone is in a room) never moves the title to another row.
	 */
	slots?: number;
	/**
	 * Something on the row is only decoration (the logo beside the hamburger), so it leaves
	 * before the title goes under the buttons: the node's CSS drops it, and the room kept for
	 * it, at `data-no-spare`. It stays when the title goes under them anyway.
	 */
	spare?: boolean;
}

/**
 * Sets `data-one-row` on the node while its title fits on one line beside its buttons, at its
 * full size; otherwise the node's CSS puts the title under them (Trevor, 2026-11-01: "if there
 * is space in the front row where there would not be reflow, we do that, otherwise, put it
 * beneath"). Decided by the row's width and the title's words alone, never by which buttons
 * happen to show, so nothing moves while a screen is in use. Measured again when the row
 * changes size, when the title or buttons change, and once the fonts have loaded. With `spare`,
 * `data-no-spare` says the title fits only once the row's decoration is gone.
 */
export function oneRow(parts: OneRowParts, ...layout: unknown[]): Attachment<HTMLElement> {
	void layout;
	return (node) => {
		/**
		 * The row's width at which the title, put beside its buttons, still wrapped or shrank: a
		 * phone measured it as fitting when it did not (Trevor, 2026-11-16: "TR / OU / BLE" on
		 * /play). The title stays under the buttons at that width, whatever the measure says.
		 */
		let squeezedAt: number | undefined;
		/** The same with the row's decoration still on it, which leaves the row without it to try. */
		let crowdedAt: number | undefined;
		/** The title last placed: until a new one is placed, how it shows says nothing of its fit. */
		let placed: string | undefined;
		/** Its one-line width at full size, and whether it now wraps or is shrunk to fit. */
		const titleWidth = (title: HTMLElement) => {
			// Every fitWords share set inside, put back to full size for the measure.
			const fitted = [title, ...title.querySelectorAll<HTMLElement>('*')].filter((el) =>
				el.style.getPropertyValue('--fit')
			);
			const shares = fitted.map((el) => el.style.getPropertyValue('--fit'));
			for (const el of fitted) el.style.setProperty('--fit', '1');
			// Each part (a logo, the words) at its own one-line width, with the gaps between them:
			// the title's own box may stretch to fill its row.
			const children = [...title.children] as HTMLElement[];
			const pieces = children.length ? children : [title];
			let wraps = false;
			const widths = pieces.map((el) => {
				const box = el.getBoundingClientRect();
				// A picture (a script's logo) has the size it shows at, and none of its own.
				if (!el.textContent?.trim()) return box.width;
				const shown = box.height;
				const { width, whiteSpace } = el.style;
				el.style.width = 'max-content';
				el.style.whiteSpace = 'nowrap';
				const line = el.getBoundingClientRect();
				el.style.width = width;
				el.style.whiteSpace = whiteSpace;
				// Taller as shown than on one line: its words wrap (half a line spare for rounding).
				if (shown > line.height * 1.5) wraps = true;
				return line.width;
			});
			const gap = parseFloat(getComputedStyle(title).columnGap) || 0;
			const measured = widths.reduce((sum, w) => sum + w, 0) + gap * (widths.length - 1);
			fitted.forEach((el, i) => el.style.setProperty('--fit', shares[i]));
			const shrunk = shares.some((share) => parseFloat(share) < 1);
			return { width: measured, squeezed: wraps || shrunk };
		};
		const actionsWidth = (actions: HTMLElement) => {
			const buttons = [...actions.children].filter(
				(el) => (el as HTMLElement).getBoundingClientRect().width > 0
			);
			const shown = actions.scrollWidth;
			if (!parts.slots || !buttons.length) return shown;
			const tap = buttons[0].getBoundingClientRect().width;
			const gap = parseFloat(getComputedStyle(actions).columnGap) || 0;
			return Math.max(shown, parts.slots * tap + (parts.slots - 1) * gap);
		};
		/** Its width on the row, measured even while hidden off it (the hamburger's room). */
		const widthOf = (el: HTMLElement) => {
			if (getComputedStyle(el).display !== 'none') return el.getBoundingClientRect().width;
			const { display } = el.style;
			el.style.display = 'block';
			const width = el.getBoundingClientRect().width;
			el.style.display = display;
			return width;
		};
		const measure = () => {
			const title = parts.title();
			const actions = parts.actions();
			if (!title || !actions) {
				delete node.dataset.oneRow;
				delete node.dataset.noSpare;
				return;
			}
			const others = (parts.others?.() ?? []).filter((el): el is HTMLElement => !!el);
			const gap = parseFloat(getComputedStyle(node).columnGap) || 0;
			const room = node.clientWidth;
			const measured = titleWidth(title);
			// Checked on the screen as well as measured: beside the buttons, the title must show
			// on one line at full size, or it goes under them for as long as the row keeps this width.
			const words = `${title.children.length} ${title.textContent}`;
			const same = placed === words;
			if (squeezedAt !== room || !same) squeezedAt = undefined;
			if (crowdedAt !== room || !same) crowdedAt = undefined;
			if (same && node.dataset.oneRow !== undefined && measured.squeezed) {
				if (parts.spare && node.dataset.noSpare === undefined) crowdedAt = room;
				else squeezedAt = room;
			}
			const beside = actionsWidth(actions);
			const fitsNow = () => {
				const items = [measured.width, beside].concat(others.map(widthOf));
				const needed = items.reduce((sum, w) => sum + w, 0) + gap * (items.length - 1);
				return needed <= room - 1 && squeezedAt === undefined;
			};
			delete node.dataset.noSpare;
			let fits = crowdedAt === undefined && fitsNow();
			if (!fits && parts.spare) {
				node.dataset.noSpare = '';
				fits = fitsNow();
				if (!fits) delete node.dataset.noSpare;
			}
			placed = words;
			if (fits) node.dataset.oneRow = '';
			else delete node.dataset.oneRow;
		};
		let frame = 0;
		const later = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(measure);
		};
		measure();
		const resize = new ResizeObserver(later);
		resize.observe(node);
		const changes = new MutationObserver(later);
		changes.observe(node, { childList: true, subtree: true, characterData: true });
		// A script's logo in the title has its width once its picture is in.
		node.addEventListener('load', later, true);
		let live = true;
		void document.fonts?.ready.then(() => {
			if (live) measure();
		});
		return () => {
			live = false;
			cancelAnimationFrame(frame);
			resize.disconnect();
			changes.disconnect();
			node.removeEventListener('load', later, true);
			delete node.dataset.oneRow;
			delete node.dataset.noSpare;
		};
	};
}
