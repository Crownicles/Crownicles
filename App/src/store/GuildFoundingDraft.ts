import { useSyncExternalStore } from "react";

type FoundingDraft = {

	/** The player asked to found a guild: the field is there. */
	open: boolean;
	name: string;
};

const BLANK: FoundingDraft = {
	open: false, name: ""
};

/** Turning a tablet moves the home of the guild tab elsewhere on the screen, and so draws it anew: the name being typed waits here. */
class GuildFoundingDraft {
	private draft = BLANK;

	private readonly listeners = new Set<() => void>();

	public readonly subscribe = (listener: () => void): () => void => {
		this.listeners.add(listener);
		return (): void => {
			this.listeners.delete(listener);
		};
	};

	public readonly getSnapshot = (): FoundingDraft => this.draft;

	public readonly start = (): void => this.set({
		...this.draft, open: true
	});

	public readonly type = (name: string): void => this.set({
		...this.draft, name
	});

	/** Once in a guild, or gone from the app, nothing is left to found. */
	public readonly forget = (): void => {
		if (this.draft !== BLANK) {
			this.set(BLANK);
		}
	};

	private set(draft: FoundingDraft): void {
		this.draft = draft;
		for (const listener of this.listeners) {
			listener();
		}
	}
}

export const guildFoundingDraft = new GuildFoundingDraft();

export function useGuildFoundingDraft(): FoundingDraft {
	return useSyncExternalStore(guildFoundingDraft.subscribe, guildFoundingDraft.getSnapshot, guildFoundingDraft.getSnapshot);
}
