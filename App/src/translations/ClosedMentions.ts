/** Whether the profile tab is still to open: a text sending a newcomer there has to say when it will. */
let profileClosed = false;

export function setProfileClosed(closed: boolean): void {
	profileClosed = closed;
}

/** The mentions of a command to try, the first one written being the right one. */
export function mentionKeys(command: string): string[] {
	const usual = `app:commandMentions.${command}`;
	return profileClosed ? [`${usual}Closed`, usual] : [usual];
}
