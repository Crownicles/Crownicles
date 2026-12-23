import {
	ReactNode, useState
} from "react";
import {
	Pressable, Text, View
} from "react-native";
import {
	Clock3, Info, Wind, Swords
} from "@/src/design/FightIcons";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	FIGHT_REACTION_KINDS, ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import { Note } from "@/src/design/Primitives";
import { QuestionSheet } from "@/src/design/Sections";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { AppIcons } from "@/src/AppIcons";
import {
	FightIconButton, useCompactFight
} from "@/src/components/FightControls";
import {
	FIGHT_ACTION_MOTIONS, FIGHT_MOTIONS
} from "@/src/display/FightMotion";
import type { FighterActions } from "@/src/components/FightFighterCard";
import { useCollectorAnswer } from "@/src/collectors/useCollectorAnswer";
import { useFight } from "@/src/store/FightStore";
import { fightActionName } from "@/src/display/Fight";
import { i18n } from "@/src/translations/i18n";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";

type CollectorProps = {
	collector: ReactionCollectorCreation; onChoose: (index: number) => void; submitting: boolean;
};

const useStyles = createStyles(colors => ({
	choices: {
		flexDirection: "row", flexWrap: "wrap", gap: Theme.spacing.sm
	},
	card: {
		flexBasis: "47%", flexGrow: 1, minWidth: 0, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.paper
	},
	rest: {
		flexBasis: "100%", backgroundColor: colors.wash
	},
	button: {
		minHeight: 78, padding: Theme.spacing.md, paddingRight: 32, gap: 8, borderRadius: 12
	},
	pressed: {
		backgroundColor: colors.wash, transform: [{ scale: 0.98 }]
	},
	disabled: { opacity: 0.45 },
	name: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.sm
	},
	label: {
		flex: 1, minWidth: 0, fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.bodySmall, lineHeight: Theme.lineHeight.bodySmall, color: colors.ink
	},
	foot: {
		flexDirection: "row", alignItems: "center", gap: 5
	},
	cost: {
		fontFamily: Theme.fonts.medium, fontSize: 10, color: colors.muted
	},
	info: {
		position: "absolute", right: 0, top: 0
	},
	header: {
		flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 9
	},
	heading: {
		fontFamily: Theme.fonts.bold, fontSize: 13, color: colors.ink
	},
	timer: {
		flexDirection: "row", alignItems: "center", gap: 4
	},
	timerText: {
		fontFamily: Theme.fonts.semiBold, fontSize: 11, color: colors.muted, fontVariant: ["tabular-nums"]
	},
	urgent: { color: colors.redInk },
	compactButton: {
		minHeight: 58, paddingVertical: 5, paddingLeft: 8, paddingRight: 28, gap: 4
	},
	compactLabel: {
		fontSize: 12, lineHeight: 16
	},
	compactChoices: { gap: 6 }
}));

const URGENT_REMAINING_SECONDS = 10;
type ActionOption = {
	id?: string; index: number; cost?: number; powerMultiplier?: number;
};

/** What an action costs and, when its damage changes during the fight, how hard it strikes now. */
type ActionFigureValues = Pick<ActionOption, "cost" | "powerMultiplier">;

function ActionFigures({
	cost, powerMultiplier
}: ActionFigureValues): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	return <View style={styles.foot}>
		{cost === undefined ? null : <><Wind size={12} color={colors.blue} /><Text style={styles.cost}>{i18n.t("app:arena.actionBreath", { value: cost })}</Text></>}
		{powerMultiplier === undefined ? null : <><Swords size={12} color={colors.muted} /><Text style={styles.cost}>{i18n.t("app:battle.powerMultiplier", { multiplier: powerMultiplier })}</Text></>}
	</View>;
}

function ActionName({
	actionId, compact
}: {
	actionId: string; compact: boolean;
}): ReactNode {
	const styles = useStyles();
	const icon = AppIcons.getIconOrNull(`fightActions.${actionId}`);
	return <View style={styles.name}>
		{icon ? <TwemojiIcon emoji={icon} size={compact ? 17 : 20} /> : null}
		<Text style={[styles.label, compact && styles.compactLabel]} numberOfLines={2}>{fightActionName(actionId)}</Text>
	</View>;
}

function FightActionButton({
	actionId, figures, disabled, onPress, onDetails
}: {
	actionId: string; figures: ActionFigureValues; disabled: boolean; onPress: () => void; onDetails: () => void;
}): ReactNode {
	const styles = useStyles();
	const compact = useCompactFight();
	const description = i18n.t(`models:fight_actions.${actionId}.description`, { defaultValue: "" });
	const resting = FIGHT_ACTION_MOTIONS.get(actionId) === FIGHT_MOTIONS.REST;
	return <View style={[styles.card, resting && styles.rest]}>
		<Pressable accessibilityRole="button" accessibilityLabel={fightActionName(actionId)} accessibilityHint={description} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} onLongPress={onDetails} style={({ pressed }) => [
			styles.button,
			compact && styles.compactButton,
			pressed && styles.pressed,
			disabled && styles.disabled
		]}>
			<ActionName actionId={actionId} compact={compact} />
			<ActionFigures {...figures} />
		</Pressable>
		<View style={styles.info}><FightIconButton icon={Info} label={i18n.t("app:battle.actionDetails", { action: fightActionName(actionId) })} onPress={onDetails} /></View>
	</View>;
}

/** An action of the grid; one this app does not know keeps its place, switched off. */
function ActionChoice({
	option, locked, onChoose, onDetails
}: {
	option: ActionOption; locked: boolean; onChoose: (index: number) => void; onDetails: (actionId: string) => void;
}): ReactNode {
	const styles = useStyles();
	const actionId = option.id;
	if (!actionId) {
		return <View style={[styles.card, styles.disabled]}><Note>{i18n.t("app:collector.unknownChoice")}</Note></View>;
	}
	return <FightActionButton
		actionId={actionId}
		figures={option}
		disabled={locked || option.index < 0}
		onPress={(): void => onChoose(option.index)}
		onDetails={(): void => onDetails(actionId)}
	/>;
}

function ActionGrid({
	options, locked, onChoose
}: {
	options: ActionOption[]; locked: boolean; onChoose: (index: number) => void;
}): ReactNode {
	const styles = useStyles();
	const [details, setDetails] = useState<string | null>(null);
	const compact = useCompactFight();
	return <>
		<View style={[styles.choices, compact && styles.compactChoices]}>
			{options.map(option => <ActionChoice key={option.id ?? `unknown:${option.index}`} option={option} locked={locked} onChoose={onChoose} onDetails={setDetails} />)}
		</View>
		{details
			? <QuestionSheet
				caption={i18n.t("app:battle.actions")}
				title={fightActionName(details)}
				onClose={(): void => setDetails(null)}
			><Note>{i18n.t(`models:fight_actions.${details}.description`, { defaultValue: "" })}</Note></QuestionSheet>
			: null}
	</>;
}

/** The power of an action whose damage changes during the fight, as the server sends it with its choice. */
function powerOf(reaction: ReactionCollectorReaction | undefined): Pick<ActionOption, "powerMultiplier"> {
	return reaction?.type === FIGHT_REACTION_KINDS.ACTION && reaction.data.powerMultiplier !== undefined
		? { powerMultiplier: reaction.data.powerMultiplier }
		: {};
}

/**
 * Every action of the fighter keeps the place the introduction gave it, enabled when the server offers it this turn;
 * a choice the introduction did not list comes after, so no reaction index is ever lost.
 */
function actionOptions(collector: ReactionCollectorCreation, actions: FighterActions): ActionOption[] {
	const options: ActionOption[] = actions.map(([id, cost]) => {
		const index = collector.reactions.findIndex(reaction => reaction.type === FIGHT_REACTION_KINDS.ACTION && reaction.data.id === id);
		return {
			id, cost, index, ...powerOf(collector.reactions[index])
		};
	});
	collector.reactions.forEach((reaction, index) => {
		if (reaction.type !== FIGHT_REACTION_KINDS.ACTION) {
			options.push({ index });
		}
		else if (!actions.some(([id]) => id === reaction.data.id)) {
			options.push({
				id: reaction.data.id, index, ...powerOf(reaction)
			});
		}
	});
	return options;
}

/** The time left to act, in red once it runs out. */
function TurnTimer({ secondsLeft }: { secondsLeft: number }): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const urgent = secondsLeft <= URGENT_REMAINING_SECONDS;
	return <View style={styles.timer}><Clock3 size={13} color={urgent ? colors.red : colors.muted} /><Text style={[styles.timerText, urgent && styles.urgent]}>{i18n.t("app:battle.seconds", { seconds: secondsLeft })}</Text></View>;
}

export function FightActions({
	collector, onChoose, submitting
}: CollectorProps): ReactNode {
	const styles = useStyles();
	const {
		answer, locked, secondsLeft
	} = useCollectorAnswer(collector, onChoose, submitting);
	const { introduction } = useFight();
	return <>
		<View style={styles.header}><Text style={styles.heading}>{i18n.t(locked ? "app:battle.actions" : "app:battle.chooseAction")}</Text><TurnTimer secondsLeft={secondsLeft} /></View>
		<ActionGrid options={actionOptions(collector, introduction?.initiatorActions ?? [])} locked={locked} onChoose={answer} />
	</>;
}

export function FightActionsWaiting({ actions }: { actions: [string, number][] }): ReactNode {
	const styles = useStyles();
	return <>
		<View style={styles.header}><Text style={styles.heading}>{i18n.t("app:battle.actions")}</Text><Text style={styles.timerText}>{i18n.t("app:battle.wait")}</Text></View>
		<ActionGrid options={actions.map(([id, cost]) => ({
			id, cost, index: -1
		}))} locked onChoose={() => undefined} />
	</>;
}
