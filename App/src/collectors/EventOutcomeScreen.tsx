import { ReactNode } from "react";
import { useEventFinds } from "@/src/collectors/EventFinds";
import { Sound } from "@/src/audio/Sounds";
import {
	Footer, Screen
} from "@/src/design/Primitives";
import {
	ActionBanner, Effect, JournalEntry
} from "@/src/design/Sections";
import {
	ReadingStory, Story
} from "@/src/design/Story";
import { BookOpen } from "@/src/design/FightIcons";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { usePlayerProfile } from "@/src/store/usePlayerProfile";
import { i18n } from "@/src/translations/i18n";

/** The name game texts greet the player with, empty until the profile has loaded. */
export function usePlayerPseudo(): string {
	const profile = usePlayerProfile();
	return profile.status === "ready" ? profile.data.pseudo : "";
}

/**
 * An entry of the player's journal, laid out the way Discord posts one: whose journal it is with the
 * event's emoji, what the event changed if anything, then the game's prose. Prompts and results
 * both use it, so an event keeps the same look from its question to its answer. A commerce passes
 * its own name as the title. Only the player reads it, so it speaks to them rather than naming them.
 */
export function EventJournal({
	emoji, title, story, notice, effects = [], sound, reading = false
}: {
	emoji?: string | undefined;
	title?: string;
	story: string;

	/** What the player has to know before reading it. */
	notice?: ReactNode;
	effects?: Effect[];
	sound?: Sound;

	/** On a reading page of its own, rather than on a card above other content. */
	reading?: boolean;
}): ReactNode {
	return <JournalEntry
		{...emoji ? { emblem: <TwemojiIcon emoji={emoji} size={reading ? Theme.fontSize.title : Theme.dimensions.headerIcon} /> } : {}}
		title={title ?? i18n.t("app:adventure.ownJournal")}
		effects={effects}
		reading={reading}
		{...sound ? { sound } : {}}
	>
		{notice}
		{reading ? <ReadingStory>{story}</ReadingStory> : <Story>{story}</Story>}
	</JournalEntry>;
}

/** How every event of the journey ends: its journal entry, then a single way on. */
export function EventOutcomeScreen({
	emoji, title, story, notice, effects, continueLabel, onContinue, pending = false, children
}: {
	emoji?: string | undefined;
	title?: string;
	story: string;
	notice?: ReactNode;
	effects: Effect[];
	continueLabel: string;
	onContinue: () => void;
	pending?: boolean;

	/** What came along with the event and has details of its own, an affection for one. */
	children?: ReactNode;
}): ReactNode {
	const {
		finds, settle
	} = useEventFinds();
	return <Screen reading>
		<EventJournal reading emoji={emoji} {...title ? { title } : {}} story={story} notice={notice} effects={[...finds, ...effects]} />
		{children}
		<Footer><ActionBanner icon={BookOpen} label={continueLabel} pending={pending} onPress={(): void => {
			settle();
			onContinue();
		}} /></Footer>
	</Screen>;
}
