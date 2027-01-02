import type { Page } from '@playwright/test';

/**
 * Controls drawn against the line above them, by their words: each box of its own (a button, a
 * field, a joined choice) less than a few pixels under a section's or a row's line (Trevor,
 * 2027-01-02: "Some spacing like this feels weird with the divider line").
 */
export async function touchingLines(page: Page): Promise<string[]> {
	return page.evaluate(() => {
		const LEAST = 3;
		const SIDES = ['Top', 'Right', 'Bottom', 'Left'] as const;
		const seen = (css: string) => {
			const n = css.match(/[\d.]+/g)?.map(Number);
			return !!n && n.length >= 3 && (n[3] ?? 1) > 0.02;
		};
		const visible = (el: Element) => {
			const box = el.getBoundingClientRect();
			return box.width > 1 && box.height > 1 && el.checkVisibility({ visibilityProperty: true });
		};
		const edge = (s: CSSStyleDeclaration, side: (typeof SIDES)[number]) =>
			parseFloat(s[`border${side}Width`]) > 0 && seen(s[`border${side}Color`]);
		const lines: { el: Element; y: number; left: number; right: number }[] = [];
		const boxes: Element[] = [];
		for (const el of document.querySelectorAll('body *')) {
			if (!visible(el) || el.closest('svg')) continue;
			const s = getComputedStyle(el);
			const box = el.getBoundingClientRect();
			const edged = SIDES.every((side) => edge(s, side));
			const ringed = s.boxShadow.includes('inset') || / 0px 0px 0px \d/.test(s.boxShadow);
			const control = el.matches(
				'button, a, input, textarea, select, [role="combobox"], [data-part="item"]'
			);
			if (control && (edged || ringed || seen(s.backgroundColor))) boxes.push(el);
			else if (!edged && !edge(s, 'Left') && !edge(s, 'Right') && box.width > 80) {
				const { left, right } = box;
				if (edge(s, 'Top'))
					lines.push({ el, y: box.top + parseFloat(s.borderTopWidth), left, right });
				if (edge(s, 'Bottom')) lines.push({ el, y: box.bottom, left, right });
			}
		}
		const out: string[] = [];
		for (const el of boxes) {
			const box = el.getBoundingClientRect();
			const at = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
			if (at && !el.contains(at) && !at.contains(el)) continue;
			const near = lines.find(
				(line) =>
					box.top - line.y > -1.5 &&
					box.top - line.y < LEAST &&
					line.left < box.right &&
					line.right > box.left
			);
			if (!near) continue;
			const words = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim();
			out.push(
				`${words.replace(/\s+/g, ' ').slice(0, 40)} [${(box.top - near.y).toFixed(1)}px under ${near.el.tagName.toLowerCase()}.${near.el.classList[0] ?? ''}]`
			);
		}
		return out;
	});
}
