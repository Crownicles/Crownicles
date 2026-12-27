import {
	ReactNode, useEffect, useState
} from "react";
import {
	Pressable, Text, View
} from "react-native";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	BIG_EVENT_DATA_KINDS, BIG_EVENT_END_POSSIBILITY_ID, BIG_EVENT_REACTION_KINDS, GENERIC_REACTION_KINDS, ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import {
	Note, SectionHeader
} from "@/src/design/Primitives";
import { i18n } from "@/src/translations/i18n";
import {
	collectorDescription, collectorTitle, isChoosable, reactionLabel
} from "@/src/collectors/CollectorLabels";
import {
	ActionBanner, ChoiceAction, ChoiceScenery
} from "@/src/design/Sections";
import {
	Check, LucideIcon
} from "@/src/design/FightIcons";
import { Theme } from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";
import {
	replyTimeLeft, spokenReplyTimeLeft
} from "@/src/collectors/ReplyCountdown";
import { BiomeScenery } from "@/src/components/BiomeScenery";
import { knownBiomes } from "@/src/display/PetExpedition";
import {
	destinationDuration, destinationName, isDestinationReaction
} from "@/src/display/Destinations";

export function useSecondsLeft(endTime: number): number {
	const [secondsLeft, setSecondsLeft] = useState(() => Math.max(0, Math.ceil((endTime - Date.now()) / 1000)));

	useEffect(() => {
		const interval = setInterval(() => setSecondsLeft(Math.max(0, Math.ceil((endTime - Date.now()) / 1000))), 1000);
		return (): void => clearInterval(interval);
	}, [endTime]);

	return secondsLeft;
}

type IndexedChoice = {
	reaction: ReactionCollectorCreation["reactions"][number];
	index: number;
	key: string;
};

const useDecisionStyles = createStyles(colors => ({
	decision: {
		marginTop: Theme.spacing.xl, gap: Theme.spacing.sm
	},
	cancel: {
		alignItems: "center", paddingVertical: Theme.spacing.md
	},
	cancelLabel: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.bodySmall, color: colors.muted
	},
	pressed: { opacity: 0.6 }
}));

const useChoiceStyles = createStyles(() => ({
	choices: { gap: Theme.spacing.md },
	actions: { gap: Theme.spacing.sm }
}));

/** A yes-or-no collector inside a popup: the answer the screen is about stands out, backing out stays discreet. */
export function CollectorDecision({
	collector, onChoose, submitting, acceptLabel, acceptIcon = Check, cancelLabel, danger = false
}: {
	collector: ReactionCollectorCreation;
	onChoose: (reactionIndex: number) => void;
	submitting: boolean;
	acceptLabel?: string;
	acceptIcon?: LucideIcon;
	cancelLabel?: string;

	/** Accepting cannot be undone. */
	danger?: boolean;
}): ReactNode {
	const styles = useDecisionStyles();
	const accept = collector.reactions.findIndex(reaction => reaction.type === GENERIC_REACTION_KINDS.ACCEPT);
	const refuse = collector.reactions.findIndex(reaction => reaction.type === GENERIC_REACTION_KINDS.REFUSE);
	return <View style={styles.decision}>
		<ActionBanner icon={acceptIcon} label={acceptLabel ?? i18n.t("app:collector.accept")} pending={submitting} danger={danger} onPress={(): void => onChoose(accept)} testID="collector-accept" />
		<Pressable accessibilityRole="button" disabled={submitting} onPress={(): void => onChoose(refuse)} style={({ pressed }): object[] => [styles.cancel, pressed && styles.pressed].filter(Boolean) as object[]}>
			<Text style={styles.cancelLabel}>{cancelLabel ?? i18n.t("app:collector.refuse")}</Text>
		</Pressable>
	</View>;
}

/** Letting the countdown of a big event run out picks its "end" outcome: Discord offers it as an emoji. */
function isEndChoice(collector: ReactionCollectorCreation, choice: IndexedChoice): boolean {
	return collector.data.type === BIG_EVENT_DATA_KINDS.COLLECTOR
		&& choice.reaction.type === BIG_EVENT_REACTION_KINDS.POSSIBILITY
		&& choice.reaction.data.name === BIG_EVENT_END_POSSIBILITY_ID;
}

function indexedChoices(collector: ReactionCollectorCreation): IndexedChoice[] {
	return collector.reactions.map((reaction, index) => ({
		reaction, index, key: `${collector.id}-${index}`
	}));
}

/** Not answering is a choice of its own: it ends the countdown at once rather than making the player wait for it. */
function SkipCountdown({
	choice, locked, onChoose
}: {
	choice: IndexedChoice; locked: boolean; onChoose: (choice: IndexedChoice) => void;
}): ReactNode {
	const styles = useDecisionStyles();
	return <Pressable
		accessibilityRole="button"
		disabled={locked}
		onPress={(): void => onChoose(choice)}
		style={({ pressed }): object[] => [styles.cancel, pressed && styles.pressed].filter(Boolean) as object[]}
		testID="collector-skip-countdown"
	>
		<Text style={styles.cancelLabel}>{i18n.t("app:collector.skipCountdown")}</Text>
	</Pressable>;
}

/** What stands beside the title of the choices, and how a screen reader says it. */
export function deadlineHint(secondsLeft: number, answering: boolean): {
	hint: string; hintLabel?: string;
} {
	if (answering) {
		return { hint: i18n.t("app:collector.answering") };
	}
	return secondsLeft === 0
		? { hint: i18n.t("app:collector.expired") }
		: {
			hint: replyTimeLeft(secondsLeft), hintLabel: spokenReplyTimeLeft(secondsLeft)
		};
}

/** A place shows the landscapes its label names, so only its name and how far it is are left to read. */
function choiceScenery(reaction: IndexedChoice["reaction"]): ChoiceScenery | undefined {
	if (!isDestinationReaction(reaction)) {
		return undefined;
	}
	const biomes = knownBiomes(reaction.data.biomes);
	return biomes.length > 0
		? {
			picture: <BiomeScenery biomes={biomes} />,
			name: destinationName(reaction.data),
			detail: destinationDuration(reaction.data)
		}
		: undefined;
}

function CollectorChoiceRow({
	choice, caption, collector, locked, onChoose
}: {
	choice: IndexedChoice;

	/** Told under the name of the choice. */
	caption?: string | undefined;
	collector: ReactionCollectorCreation;
	locked: boolean;
	onChoose: (choice: IndexedChoice) => void;
}): ReactNode {
	const choosable = isChoosable(choice.reaction, collector.data);
	const disabled = locked || !choosable;
	return <ChoiceAction
		key={choice.key}
		disabled={disabled}
		onPress={(): void => {
			if (!disabled) {
				onChoose(choice);
			}
		}}
		label={[reactionLabel(choice.reaction, collector.data), ...caption === undefined ? [] : [caption]].join("\n")}
		scenery={choiceScenery(choice.reaction)}
	/>;
}

/** The kind of choice drawn before the others, and what is told under its name. */
export type LeadingChoice = {
	type: ReactionCollectorReaction["type"]; caption?: string | undefined;
};

/**
 * Renders any collector: a statement, the choices in the order the server sent them, and a
 * reply deadline. Answering means sending back the position of the choice: a choice may be drawn first,
 * but always keeps the position the server gave it.
 * @param collector Collector to display
 * @param onChoose Called with the index of the chosen reaction
 * @param lead The kind of choice drawn before the others, if any
 */
export function CollectorChoices({
	collector, onChoose, submitting = false, lead
}: {
	collector: ReactionCollectorCreation;
	onChoose: (reactionIndex: number) => void;
	submitting?: boolean;
	lead?: LeadingChoice;
}): ReactNode {
	const styles = useChoiceStyles();
	const secondsLeft = useSecondsLeft(collector.endTime);
	const [answeredCollectorId, setAnsweredCollectorId] = useState<string | null>(null);
	const locked = answeredCollectorId === collector.id || submitting || secondsLeft === 0;
	const choose = (choice: IndexedChoice): void => {
		setAnsweredCollectorId(collector.id);
		onChoose(choice.index);
	};
	const choices = indexedChoices(collector);
	const endChoice = choices.find(choice => isEndChoice(collector, choice));
	const isLead = (choice: IndexedChoice): boolean => choice.reaction.type === lead?.type;

	// Only the drawing is reordered: each choice keeps the index the server gave it.
	const drawn = [...choices.filter(isLead), ...choices.filter(choice => !isLead(choice) && choice !== endChoice)];

	const answering = submitting || answeredCollectorId === collector.id;

	return (
		<View style={styles.choices}>
			<SectionHeader action={deadlineHint(secondsLeft, answering)} hintStandsOut>{i18n.t("app:collector.yourAction")}</SectionHeader>
			<View style={styles.actions}>{drawn.map(choice => <CollectorChoiceRow
				key={choice.key}
				choice={choice}
				caption={isLead(choice) ? lead?.caption : undefined}
				collector={collector}
				locked={locked}
				onChoose={choose}
			/>)}</View>
			{endChoice
				? <>
					<Note>{i18n.t("app:collector.silenceCounts")}</Note>
					<SkipCountdown choice={endChoice} locked={locked} onChoose={choose} />
				</>
				: null}
		</View>
	);
}

export function CollectorPrompt({
	collector, onChoose, submitting = false
}: {
	collector: ReactionCollectorCreation;
	onChoose: (reactionIndex: number) => void;
	submitting?: boolean;
}): ReactNode {
	const description = collectorDescription(collector);

	return (
		<View>
			<SectionHeader>{collectorTitle(collector.data)}</SectionHeader>
			{description ? <Note>{description}</Note> : null}
			<CollectorChoices collector={collector} onChoose={onChoose} submitting={submitting} />
		</View>
	);
}
