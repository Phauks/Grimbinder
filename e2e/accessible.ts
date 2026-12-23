import { expect, type Page } from '@playwright/test';
import axe from 'axe-core';

// The Web Content Accessibility Guidelines 2.2, levels A and AA, as far as a program can check
// them (axe-core, https://github.com/dequelabs/axe-core). What it can't tell, such as whether the
// order of a screen makes sense when read out, still needs a person.

const STANDARDS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const RULES_OFF = {
	// Pinch to zoom has its own switch (Settings > Text), off at first (Trevor, 2026-10-19).
	'meta-viewport': { enabled: false },
	// The name starts with what is written on the button; the rest of it, such as an ability, is
	// left out so that a list reads out quickly.
	'label-content-name-mismatch': { enabled: false }
};

/** The setup sheet's columns are narrow on a phone; the Players drop-down above picks the same. */
const NOT_CHECKED = ['[data-testid="setup-table"] button'];

/** Fails with each fault found on the screen as it is now: the rule, and the element. */
export async function expectAccessible(page: Page): Promise<void> {
	await page.evaluate(axe.source);
	const found = await page.evaluate(
		async ({ values, rules, exclude }) => {
			const inPage = window as unknown as { axe: typeof axe };
			const { violations } = await inPage.axe.run(
				{ include: [document], exclude },
				{ runOnly: { type: 'tag', values }, rules, resultTypes: ['violations'] }
			);
			return violations.flatMap(({ id, help, nodes }) =>
				nodes.map(({ target, html }) => `${id}: ${help}: ${target.join(' ')} ${html.slice(0, 160)}`)
			);
		},
		{ values: STANDARDS, rules: RULES_OFF, exclude: NOT_CHECKED.map((at) => [at]) }
	);
	expect(found).toEqual([]);
}
