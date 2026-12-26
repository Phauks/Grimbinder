/** Who writes for the Helper, the same in both builders and remembered on the device. */
import { type HelperChoice, helperChoice } from '#lib/core/helper/helper.ts';
import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';

const CHOICE_KEY = 'grim-games:helper-model:v1';

class ChosenModel {
	#choice = $state(helperChoice(readStoredText(CHOICE_KEY)));

	get current(): HelperChoice {
		return this.#choice;
	}
	set current(choice: HelperChoice) {
		this.#choice = choice;
		writeStoredText(CHOICE_KEY, choice);
	}
}

export const chosenModel = new ChosenModel();
