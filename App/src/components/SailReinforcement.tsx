import { ReactNode } from "react";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	GENERIC_REACTION_KINDS, REPORT_COLLECTOR_DATA_KINDS
} from "ws-packets/src/fromServer/collectors";
import { REINFORCE_SAIL_OUTCOMES } from "ws-packets/src/fromServer/report/ReportReinforceSailRes";
import { ReportTravelSummaryRes } from "ws-packets/src/fromServer/report/ReportTravelSummaryRes";
import { AppIcons } from "@/src/AppIcons";
import {
	EventOutcomeScreen, usePlayerPseudo
} from "@/src/collectors/EventOutcomeScreen";
import type { SailOutcome } from "@/src/collectors/ReportEventStore";
import {
	Check, Hammer
} from "@/src/design/FightIcons";
import {
	Button, ButtonRow
} from "@/src/design/Primitives";
import {
	ActionBanner, Card, Fact, QuestionSheet, Refusal
} from "@/src/design/Sections";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { formatNumber } from "@/src/display/Amounts";
import {
	plainLines, plainStory
} from "@/src/display/Markdown";
import { materialName } from "@/src/display/Resources";
import { gameRules } from "@/src/rules/GameRules";
import { useSailReinforcement } from "@/src/store/useReportActions";
import { i18n } from "@/src/translations/i18n";

const SAIL_TEXTS = "commands:report.reinforceSail";

/** On the boat leaving the island, cloth and thread make it arrive sooner: an aside, the dark banner being the way on. */
export function SailBanner({
	sail
}: {
	sail: NonNullable<ReportTravelSummaryRes["sail"]>;
}): ReactNode {
	const {
		submit, pending, message
	} = useSailReinforcement();
	return <>
		<ActionBanner
			icon={Hammer}
			emoji={AppIcons.getIcon("inventory.materials")}
			label={i18n.t(`${SAIL_TEXTS}.button`)}
			{...sail.canReinforce
				? {}
				: { lock: { reason: i18n.t(`${SAIL_TEXTS}.buttonMissingMaterials`, { quantity: gameRules().sailMaterialQuantity }) } }}
			pending={pending}
			quiet
			onPress={(): void => {
				submit().catch(console.error);
			}}
			testID="reinforce-sail"
		/>
		{message ? <Refusal>{message}</Refusal> : null}
	</>;
}

/** What reinforcing the sail brings is told as on Discord, and the materials Core picked in the bag are named before being spent. */
export function SailCollector({
	collector, onChoose, submitting
}: {
	collector: ReactionCollectorCreation;
	onChoose: (reactionIndex: number) => void;
	submitting: boolean;
}): ReactNode {
	const pseudo = usePlayerPseudo();
	if (collector.data.type !== REPORT_COLLECTOR_DATA_KINDS.REINFORCE_SAIL) {
		return null;
	}
	const {
		damage, materials
	} = collector.data.data;
	const answer = (kind: string): void => {
		const index = collector.reactions.findIndex(reaction => reaction.type === kind);
		if (index >= 0 && !submitting) {
			onChoose(index);
		}
	};
	const refuse = (): void => answer(GENERIC_REACTION_KINDS.REFUSE);
	return <QuestionSheet
		caption={i18n.t(`${SAIL_TEXTS}.button`)}
		title={plainStory(i18n.t(`${SAIL_TEXTS}.offerTitle`, { pseudo }))}
		subtitle={plainLines(i18n.t(`${SAIL_TEXTS}.offerDescription`, {
			damage: i18n.t(`${SAIL_TEXTS}.damages.${damage}`), materials: ""
		})).trim()}
		emblem={<TwemojiIcon emoji={AppIcons.getIcon("guild.isOnBoat")} size={Theme.dimensions.headerIcon} />}
		onClose={refuse}
	>
		<Card>{materials.map(material => <Fact
			key={material.materialId}
			label={materialName(material.materialId)}
			value={`-${formatNumber(material.quantity)}`}
		/>)}</Card>
		<ActionBanner
			icon={Check}
			label={i18n.t(`${SAIL_TEXTS}.button`)}
			pending={submitting}
			onPress={(): void => answer(GENERIC_REACTION_KINDS.ACCEPT)}
		/>
		<ButtonRow>
			<Button disabled={submitting} onPress={refuse}>{i18n.t("app:adventure.tokens.use.cancel")}</Button>
		</ButtonRow>
	</QuestionSheet>;
}

/** The boat speeds up under its whole sail, or the occasion is gone and nothing was spent. */
export function SailOutcomeScreen({
	outcome, onContinue
}: {
	outcome: SailOutcome; onContinue: () => void;
}): ReactNode {
	const pseudo = usePlayerPseudo();
	const reinforced = outcome.type === REINFORCE_SAIL_OUTCOMES.REINFORCED;
	return <EventOutcomeScreen
		emoji={AppIcons.getIconOrNull("guild.isOnBoat") ?? undefined}
		title={plainStory(i18n.t(`${SAIL_TEXTS}.${reinforced ? "acceptTitle" : "unavailableTitle"}`, { pseudo }))}
		story={i18n.t(reinforced ? `${SAIL_TEXTS}.accept.${outcome.damage}` : `${SAIL_TEXTS}.unavailableDescription`)}
		effects={[]}
		continueLabel={i18n.t("app:adventure.event.continue")}
		onContinue={onContinue}
	/>;
}
