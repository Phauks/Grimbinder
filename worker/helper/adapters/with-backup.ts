/**
 * The model someone chose, and another for when it doesn't answer: the credits that pay for it are
 * used up, or its maker is down. Once the backup has answered it finishes the ask. An ask the
 * chosen model declines goes to nobody else.
 */
import {
	type HelperModel,
	ModelDeclined,
	type ModelMessage
} from '../../../src/lib/core/helper/helper.ts';

export class WithBackup implements HelperModel {
	readonly #chosen: HelperModel;
	readonly #makeBackup: () => HelperModel;
	#backup: HelperModel | undefined;

	/** `makeBackup`: called when it is needed, so its time starts then. */
	constructor(chosen: HelperModel, makeBackup: () => HelperModel) {
		this.#chosen = chosen;
		this.#makeBackup = makeBackup;
	}

	get model(): string {
		return (this.#backup ?? this.#chosen).model;
	}
	/** Whether the chosen model didn't answer. */
	get usedBackup(): boolean {
		return !!this.#backup;
	}

	async complete(messages: readonly ModelMessage[]): Promise<string> {
		if (!this.#backup) {
			try {
				return await this.#chosen.complete(messages);
			} catch (error) {
				if (error instanceof ModelDeclined) throw error;
				// Never what was asked: only what the model's host says went wrong.
				console.error('helper: backup used,', error instanceof Error ? error.message : 'no answer');
				this.#backup = this.#makeBackup();
			}
		}
		return this.#backup.complete(messages);
	}
}
