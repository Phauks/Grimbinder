/** The secret choices a game offers: the app's ready ones, named here, and its own. */
import { rulesetOf } from '#lib/core/data/ruleset/index.ts';
import type { Game } from '#lib/core/model/index.ts';
import { READY_CHOICES, type ReadyChoice } from '#lib/core/secret-choice/ready.ts';
import type { SecretChoiceRule } from '#lib/core/secret-choice/types.ts';
import type { PlainMessageKey } from '#lib/i18n/catalog.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

const named = ({ options, ...choice }: ReadyChoice): SecretChoiceRule => ({
	...choice,
	name: t(`secret-choice.ready.${choice.id}` as PlainMessageKey),
	...(options
		? {
				options: options.map((option) => ({
					...option,
					name: t(`secret-choice.option.${option.id}` as PlainMessageKey)
				}))
			}
		: {})
});

/** The ready ones, each as a game's file would write it. */
export const readyChoices = (): SecretChoiceRule[] => READY_CHOICES.map(named);

/** The game's own first, then the ready ones it has none in place of. */
export function offeredChoices(game: Pick<Game, 'script'>): SecretChoiceRule[] {
	const own = rulesetOf(game.script).secretChoices;
	return [...own, ...readyChoices().filter((ready) => !own.some((c) => c.id === ready.id))];
}
