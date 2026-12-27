/** Follows a link as if it was pressed, which leaves this page where it is. */
export function follow(href: string, download = false): void {
	const link = document.createElement('a');
	link.href = href;
	if (download) link.download = '';
	document.body.append(link);
	link.click();
	link.remove();
}
