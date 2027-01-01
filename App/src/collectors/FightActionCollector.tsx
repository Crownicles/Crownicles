import {
	ReactNode, useState
} from "react";
import {
	Pressable, type PressableProps, Text, View
} from "react-native";
import {
	Wind, Swords
} from "@/src/design/FightIcons";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	FIGHT_REACTION_KINDS, ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import { Sounds } from "@/src/audio/Sounds";
import { Haptics } from "@/src/design/Haptics";
import {
	Note, oneWordFit
} from "@/src/design/Primitives";
import { QuestionSheet } from "@/src/design/Sections";
import {
	FIXED_FRAME_TEXT_SCALE, Theme
} from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { AppIcons } from "@/src/AppIcons";
import { useCompactFight } from "@/src/components/FightControls";
import {
	FIGHT_ACTION_MOTIONS, FIGHT_MOTIONS
} from "@/src/display/FightMotion";
import type { FighterActions } from "@/src/components/FightFighterCard";
import { useCollectorAnswer } from "@/src/collectors/useCollectorAnswer";
import { useFight } from "@/src/store/FightStore";
import { fightActionName } from "@/src/display/Fight";
import { formatNumber } from "@/src/display/Amounts";
import { joinFacts } from "@/src/display/Facts";
import { gameRules } from "@/src/rules/GameRules";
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
		flexBasis: "47%", flexGrow: 1, minWidth: 0, borderWidth: 1, borderColor: colors.line, borderRadius: Theme.radius, backgroundColor: colors.paper
	},
	rest: { flexBasis: "100%" },
	button: {
		minHeight: 68, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: Theme.spacing.sm, paddingHorizontal: Theme.spacing.md, borderRadius: Theme.radius
	},

	/** The attack can be tried, but the breath it lacks makes it likely to fail. */
	risky: {
		borderColor: "transparent", backgroundColor: colors.wash
	},
	riskyIcon: { opacity: 0.45 },
	riskyLabel: { color: colors.muted },
	pressed: {
		backgroundColor: colors.wash, transform: [{ scale: 0.98 }]
	},
	disabled: { opacity: 0.45 },
	body: {
		flex: 1, minWidth: 0, gap: 2
	},
	label: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.rowTitle, lineHeight: 17, color: colors.ink
	},
	foot: {
		flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 6
	},
	figure: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.xs
	},
	cost: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.caption, lineHeight: 16, color: colors.muted, fontVariant: ["tabular-nums"]
	},
	riskText: { color: colors.redInk },
	compactButton: {
		minHeight: 48, paddingVertical: 5, paddingHorizontal: 10, gap: Theme.spacing.sm
	},
	compactLabel: {
		fontSize: Theme.fontSize.bodySmall, lineHeight: 16
	},
	compactChoices: { gap: 6 }
}));

const ACTION_EMOJI = {
	roomy: 28, compact: 22
} as const;

type ActionOption = {
	id?: string;
	index: number;
	cost?: number;
	powerMultiplier?: number;

	/** Costs more breath than the player has left. */
	breathless?: boolean;

	/** The breath the player has left. */
	breath?: number;
};

/** What an action costs, the risk of playing it short of breath and, when its damage changes during the fight, how hard it strikes now. */
type ActionFigureValues = Pick<ActionOption, "cost" | "breath" | "powerMultiplier" | "breathless">;

function failureRisk(): string {
	return i18n.t("app:battle.failureRisk", { percent: gameRules().breathlessAttack.failurePercent });
}

function ActionFigures({
	cost, breath, powerMultiplier, breathless = false
}: ActionFigureValues): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	return <View style={styles.foot}>
		{cost === undefined
			? null
			: <View style={styles.figure}>
				<Wind size={13} color={breathless ? colors.redInk : colors.blue} />
				<Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={[styles.cost, breathless && styles.riskText]}>{breathless
					? i18n.t("app:profile.formats.progress", {
						value: breath, max: cost
					})
					: formatNumber(cost)}</Text>
			</View>}
		{breathless ? <Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={[styles.cost, styles.riskText]}>{failureRisk()}</Text> : null}
		{powerMultiplier === undefined ? null : <View style={styles.figure}><Swords size={12} color={colors.muted} /><Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.cost}>{i18n.t("app:battle.powerMultiplier", { multiplier: powerMultiplier })}</Text></View>}
	</View>;
}

/** Assistive tech reads the figures the button draws, and is offered the details a long press opens. */
function actionAccessibility(actionId: string, {
	cost, breathless
}: ActionFigureValues): Pick<PressableProps, "accessibilityLabel" | "accessibilityHint" | "accessibilityActions"> {
	const name = fightActionName(actionId);
	return {
		accessibilityLabel: name,
		accessibilityHint: joinFacts([
			cost !== undefined && i18n.t("app:arena.actionBreath", { value: cost }),
			breathless && failureRisk(),
			i18n.t(`models:fight_actions.${actionId}.description`, { defaultValue: "" })
		]),
		accessibilityActions: [
			{
				name: "longpress", label: i18n.t("app:battle.actionDetails", { action: name })
			}
		]
	};
}

/** A name up to this long fits its button on every phone; Android would shrink it all the same if it were asked to fit. */
const LONGEST_PLAIN_NAME = 13;

function ActionBody({
	actionId, figures
}: {
	actionId: string; figures: ActionFigureValues;
}): ReactNode {
	const styles = useStyles();
	const compact = useCompactFight();
	const icon = AppIcons.getIconOrNull(`fightActions.${actionId}`);
	const name = fightActionName(actionId);
	return <>
		{icon ? <View style={figures.breathless && styles.riskyIcon}><TwemojiIcon emoji={icon} size={compact ? ACTION_EMOJI.compact : ACTION_EMOJI.roomy} /></View> : null}
		<View style={styles.body}>
			<Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={[
				styles.label,
				compact && styles.compactLabel,
				figures.breathless && styles.riskyLabel
			]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75} {...name.length > LONGEST_PLAIN_NAME ? oneWordFit(name) : {}}>{name}</Text>
			<ActionFigures {...figures} />
		</View>
	</>;
}

/** An attack out of reach still opens its details: the button is announced as disabled, but keeps its long press. */
function FightActionButton({
	actionId, figures, disabled, onPress, onDetails
}: {
	actionId: string; figures: ActionFigureValues; disabled: boolean; onPress: () => void; onDetails: () => void;
}): ReactNode {
	const styles = useStyles();
	const compact = useCompactFight();
	const resting = FIGHT_ACTION_MOTIONS.get(actionId) === FIGHT_MOTIONS.REST;
	return <View style={[
		styles.card,
		resting && styles.rest,
		figures.breathless && !disabled && styles.risky
	]}>
		<Pressable
			accessibilityRole="button"
			{...actionAccessibility(actionId, figures)}
			accessibilityState={{ disabled }}
			onAccessibilityAction={onDetails}
			onPress={disabled
				? undefined
				: (): void => {
					Haptics.selection();
					Sounds.play("pick");
					onPress();
				}}
			onLongPress={onDetails}
			style={({ pressed }) => [
				styles.button,
				compact && styles.compactButton,
				pressed && !disabled && styles.pressed,
				disabled && styles.disabled
			]}
		><ActionBody actionId={actionId} figures={figures} /></Pressable>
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

export function FightActions({
	collector, breath, onChoose, submitting
}: CollectorProps & { breath?: number }): ReactNode {
	const {
		answer, locked
	} = useCollectorAnswer(collector, onChoose, submitting);
	const { introduction } = useFight();
	const options = actionOptions(collector, introduction?.initiatorActions ?? []).map(option => ({
		...option, ...breath === undefined ? {} : { breath }, breathless: !submitting && breath !== undefined && option.cost !== undefined && option.cost > breath
	}));
	return <ActionGrid options={options} locked={locked} onChoose={answer} />;
}

export function FightActionsWaiting({ actions }: { actions: [string, number][] }): ReactNode {
	return <ActionGrid options={actions.map(([id, cost]) => ({
		id, cost, index: -1
	}))} locked onChoose={() => undefined} />;
}
