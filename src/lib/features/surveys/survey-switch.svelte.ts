import { readStoredText, writeStoredText } from '#lib/ui/stored.ts';

const KEY = 'grim-games:surveys-off:v1';

/** Whether this device ever shows a survey, or notes anything for one. */
class SurveySwitch {
	#on = $state(readStoredText(KEY) !== 'off');

	get on(): boolean {
		// Turned off in another tab counts here too.
		return this.#on && readStoredText(KEY) !== 'off';
	}

	/** Only for `turnSurveys` (moments.ts), which also clears what was noted. */
	set(on: boolean): void {
		this.#on = on;
		writeStoredText(KEY, on ? undefined : 'off');
	}
}

export const surveySwitch = new SurveySwitch();
