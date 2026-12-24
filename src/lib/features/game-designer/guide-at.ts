/**
 * Where a Game designer guide link opens the format guide (`ModeFormatGuide`'s `at`): a
 * section (`top`, `part:<name>`) and, in it, the field to scroll to.
 */
export interface GuideAt {
	section: string;
	field?: string;
}
