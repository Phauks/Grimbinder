import type { Page } from '@playwright/test';
import crookedCouncil from '../src/lib/core/testing/games/crooked-council.game.json' with { type: 'json' };
import crossedWires from '../src/lib/core/testing/games/crossed-wires.game.json' with { type: 'json' };
import dryCounty from '../src/lib/core/testing/games/dry-county.game.json' with { type: 'json' };
import foolsGold from '../src/lib/core/testing/games/fools-gold.game.json' with { type: 'json' };
import imposter from '../src/lib/core/testing/games/imposter.game.json' with { type: 'json' };
import mafia from '../src/lib/core/testing/games/mafia.game.json' with { type: 'json' };
import werewolf from '../src/lib/core/testing/games/werewolf.game.json' with { type: 'json' };

const FILES = {
	werewolf,
	mafia,
	imposter,
	'crooked-council': crookedCouncil,
	'crossed-wires': crossedWires,
	'dry-county': dryCounty,
	'fools-gold': foolsGold
};

/**
 * Puts a game that comes from the Workshop (Trevor, 2026-12-23: "Werewolf and Mafia should not
 * be built into the app") in the Library before the page's first load, as a download leaves it.
 */
export async function addGameFiles(page: Page, ...games: (keyof typeof FILES)[]): Promise<void> {
	await page.addInitScript(
		(files) => {
			const key = 'grim-games:custom-games:v1';
			if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(files));
		},
		games.map((game) => FILES[game])
	);
}
