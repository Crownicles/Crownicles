import {
	ReactNode, useState
} from "react";
import { View } from "react-native";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	EXPEDITION_DATA_KINDS, EXPEDITION_REACTION_KINDS, ReactionCollectorData
} from "ws-packets/src/fromServer/collectors";
import {
	ExpeditionProgress, PetBasicInfo
} from "ws-packets/src/objects/PetExpedition";
import {
	Button, ButtonRow, Note, Screen
} from "@/src/design/Primitives";
import {
	ActionBanner, Effect, EFFECT_TONES, Effects, ExpandableList, Fact, FullScreen, JournalEntry, Lock, Standing, useSheetDismissal
} from "@/src/design/Sections";
import { BottomSheet } from "@/src/design/BottomSheet";
import { useAfterDismissal } from "@/src/design/useAfterDismissal";
import {
	Check, CircleAlert, Flag, House, PawPrint
} from "@/src/design/FightIcons";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { Story } from "@/src/design/Story";
import { Theme } from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";
import { ExpeditionOptionRow } from "@/src/components/ExpeditionDetails";
import { ImpatientPet } from "@/src/components/PetReaction";
import { CollectorChoices } from "@/src/collectors/CollectorPrompt";
import { useCollectorAnswer } from "@/src/collectors/useCollectorAnswer";
import {
	expeditionLocationName, expeditionPetContext, expeditionPetIcon, expeditionPetName, expeditionRisk
} from "@/src/display/PetExpedition";
import {
	formatNumber, formatSignedNumber
} from "@/src/display/Amounts";
import { missionDate } from "@/src/display/Missions";
import { AppIcons } from "@/src/AppIcons";
import { ReplyCountdown } from "@/src/collectors/ReplyCountdown";
import { i18n } from "@/src/translations/i18n";

const PET_EMBLEM_SIZE = 34;

const useStyles = createStyles(() => ({
	options: {
		gap: Theme.spacing.sm, marginBottom: Theme.spacing.lg
	},
	intro: { marginBottom: Theme.spacing.lg },
	actions: { gap: Theme.spacing.sm }
}));

type ExpeditionData = Extract<ReactionCollectorData, { type: typeof EXPEDITION_DATA_KINDS[keyof typeof EXPEDITION_DATA_KINDS] }>;
const EXPEDITION_KINDS = new Set<ReactionCollectorData["type"]>(Object.values(EXPEDITION_DATA_KINDS));
type MenuProps = {
	collector: ReactionCollectorCreation;
	data: ExpeditionData;
	locked: boolean;
	onChoose: (index: number) => void;

	/** Leaves the pet at home, once the player knows what it costs. */
	onStay: () => void;
};

export function isExpeditionCollector(data: ReactionCollectorData): data is ExpeditionData {
	return EXPEDITION_KINDS.has(data.type);
}

type ChoiceData = Extract<ExpeditionData, { type: typeof EXPEDITION_DATA_KINDS.CHOICE }>["data"];

/** Who leaves and what the guild can pack for the trip, in the line under the title. */
function menuSubtitle(data: ExpeditionData): string {
	const pet = expeditionPetName(data.data.pet);
	if (data.type !== EXPEDITION_DATA_KINDS.CHOICE) {
		return pet;
	}
	return data.data.hasGuild && data.data.guildFoodAmount !== undefined
		? i18n.t("app:expedition.provisions", {
			pet, rations: i18n.t("commands:petExpedition.foodCost", { count: data.data.guildFoodAmount })
		})
		: i18n.t("app:expedition.noProvisions", { pet });
}

function ExpeditionDataDetails({ data }: { data: ExpeditionData }): ReactNode {
	const styles = useStyles();
	if (data.type === EXPEDITION_DATA_KINDS.CHOICE) {
		return <View style={styles.intro}>
			<Story>{i18n.t("commands:petExpedition.chooseExpedition", { petDisplay: `**${expeditionPetName(data.data.pet)}**` })}</Story>
		</View>;
	}
	return <ExpandableList>
		<Fact label={i18n.t("app:expedition.destination")} value={expeditionLocationName(data.data)} />
		<Fact label={i18n.t("app:expedition.risk")} value={expeditionRisk(data.data.riskCategory)} />
		{data.data.foodConsumed !== undefined ? <Fact label={i18n.t("app:expedition.foodConsumed")} value={formatNumber(data.data.foodConsumed)} /> : null}
	</ExpandableList>;
}

function neutral(label: string, value: string, emoji: string): Effect {
	return {
		label, value, tone: EFFECT_TONES.NEUTRAL, emoji
	};
}

/** What Discord lists under the trip, as the chips an event result wears. */
function progressEffects(data: ExpeditionProgress): Effect[] {
	return [
		neutral(i18n.t("app:expedition.risk"), i18n.t(`commands:petExpedition.riskCategories.${data.riskCategory}`), AppIcons.getIcon(`expedition.risk.${data.riskCategory}`)),
		neutral(i18n.t("app:expedition.returnAt"), missionDate(data.returnTime), AppIcons.getIcon("expedition.duration")),
		...data.foodConsumed ? [neutral(i18n.t("app:expedition.foodConsumed"), formatNumber(data.foodConsumed), AppIcons.getIcon("expedition.food"))] : []
	];
}

/**
 * The pet page follows the trip and recalls from its own button; this sheet only shows when Core asks
 * about the trip another way, told as an entry of the journal.
 */
function ExpeditionInProgress({
	collector, data, locked, onChoose
}: {
	collector: ReactionCollectorCreation; data: ExpeditionProgress; locked: boolean; onChoose: (index: number) => void;
}): ReactNode {
	const styles = useStyles();
	const [confirming, setConfirming] = useState(false);
	const recallIndex = collector.reactions.findIndex(reaction => reaction.type === EXPEDITION_REACTION_KINDS.RECALL);
	const closeIndex = collector.reactions.findIndex(reaction => reaction.type === EXPEDITION_REACTION_KINDS.CLOSE);
	const petDisplay = `**${expeditionPetName(data.pet)}**`;
	return <>
		<JournalEntry
			plain
			emblem={<TwemojiIcon emoji={expeditionPetIcon(data.pet)} size={Theme.dimensions.headerIcon} />}
			title={i18n.t(`app:expedition.titles.${EXPEDITION_DATA_KINDS.PROGRESS}`)}
			effects={progressEffects(data)}
		>
			<Story>{i18n.t("commands:petExpedition.inProgressDescription.intro", { petDisplay })}</Story>
			<Story>{i18n.t("commands:petExpedition.inProgressDescription.destination", { location: expeditionLocationName(data) })}</Story>
		</JournalEntry>
		<View style={styles.actions}>
			{closeIndex >= 0 ? <ActionBanner icon={PawPrint} label={i18n.t("app:common.back")} pending={locked} onPress={(): void => onChoose(closeIndex)} /> : null}
			{confirming
				? <>
					<Note>{i18n.t("app:expedition.recallWarning")}</Note>
					<ActionBanner icon={Check} label={i18n.t("app:expedition.confirmRecall")} pending={locked} onPress={(): void => onChoose(recallIndex)} />
				</>
				: null}
		</View>
		{recallIndex >= 0
			? <ButtonRow><Button
				emoji={AppIcons.getIcon("expedition.recall")}
				disabled={locked}
				onPress={(): void => setConfirming(!confirming)}
			>{i18n.t("app:expedition.recall")}</Button></ButtonRow>
			: null}
	</>;
}

/** Whether the pet would leave without all the rations of the trip. */
function lacksRations(option: ChoiceData["expeditions"][number], data: ChoiceData): boolean {
	return option.foodCost > (data.hasGuild ? data.guildFoodAmount ?? 0 : 0);
}

/** What leaving short of rations does, read before the pet leaves. */
function rationsWarning(option: ChoiceData["expeditions"][number] | undefined, data: ChoiceData): Lock | undefined {
	return option && data.noFoodRiskMultiplier !== undefined && lacksRations(option, data)
		? {
			reason: i18n.t("app:expedition.missingRations", { multiplier: data.noFoodRiskMultiplier }), icon: CircleAlert
		}
		: undefined;
}

/** The three destinations fit on one screen: a tap picks one, the single button below sends the pet there. */
function DestinationChoices({
	collector, data, locked, onChoose, onStay
}: Omit<MenuProps, "data"> & { data: ChoiceData }): ReactNode {
	const styles = useStyles();
	const [selected, setSelected] = useState<string | null>(null);
	const chosenIndex = collector.reactions.findIndex(reaction => reaction.type === EXPEDITION_REACTION_KINDS.SELECT && reaction.data.expeditionId === selected);
	const warning = rationsWarning(data.expeditions.find(option => option.id === selected), data);
	return <>
		<View style={styles.options}>{data.expeditions.map(option => <ExpeditionOptionRow
			key={option.id}
			option={option}
			selected={option.id === selected}
			disabled={locked}
			short={lacksRations(option, data)}
			onSelect={(): void => setSelected(option.id)}
		/>)}</View>
		<ActionBanner
			icon={Flag}
			label={i18n.t(selected === null ? "commands:petExpedition.selectPlaceholder" : "app:expedition.start")}
			pending={locked}
			disabled={chosenIndex < 0}
			{...warning ? { hint: warning } : {}}
			onPress={(): void => onChoose(chosenIndex)}
		/>
		<ButtonRow><Button disabled={locked} onPress={onStay}>{i18n.t("app:expedition.stay.button")}</Button></ButtonRow>
	</>;
}

function ExpeditionOptions({
	collector, data, locked, onChoose, onStay
}: MenuProps): ReactNode {
	if (data.type !== EXPEDITION_DATA_KINDS.CHOICE) {
		return <CollectorChoices collector={collector} onChoose={onChoose} submitting={locked} />;
	}
	return <DestinationChoices collector={collector} data={data.data} locked={locked} onChoose={onChoose} onStay={onStay} />;
}

/** What the pet would lose by staying; nothing when it forgives, or when the server is too old to say. */
function stayCost(data: ExpeditionData): number {
	return data.type === EXPEDITION_DATA_KINDS.CHOICE ? data.data.cancellationLoveLost ?? 0 : 0;
}

function petContext(pet: PetBasicInfo): {
	pet: string; context: string;
} {
	return {
		pet: expeditionPetName(pet), context: expeditionPetContext(pet)
	};
}

/** The pet was longing to go: before it is left at home, the player reads what that does to it. */
function StayAtHome({
	pet, loveLost, asked, onBack, onStay
}: {
	pet: PetBasicInfo; loveLost: number; asked: boolean; onBack: () => void; onStay: () => void;
}): ReactNode {
	const confirmation = useAfterDismissal();
	const dismissal = useSheetDismissal(asked, confirmation.onDismissed);
	const styles = useStyles();
	const told = petContext(pet);
	return dismissal.mounted
		? <BottomSheet onClose={onBack} visible={dismissal.visible} {...dismissal.onDismissed ? { onDismissed: dismissal.onDismissed } : {}} testID="expedition-stay">
			<Standing
				emblem={<TwemojiIcon emoji={expeditionPetIcon(pet)} size={PET_EMBLEM_SIZE} />}
				caption={i18n.t("app:expedition.stay.eyebrow", told)}
				title={i18n.t("app:expedition.stay.title", told)}
			/>
			<Story>{i18n.t("app:expedition.stay.text", told)}</Story>
			<Effects items={[
				{
					label: i18n.t("app:expedition.love"), value: formatSignedNumber(-loveLost), tone: EFFECT_TONES.LOSS, emoji: AppIcons.getIcon("expedition.disliked")
				}
			]} />
			<View style={styles.actions}>
				<ActionBanner icon={Flag} label={i18n.t("app:expedition.stay.back")} onPress={onBack} />
				<ButtonRow><Button variant="danger" icon={House} onPress={(): void => {
					// iOS loses a window opened while this one leaves: the answer waits for it to be put away.
					confirmation.defer(onStay);
					onBack();
				}}>{i18n.t("app:expedition.stay.confirm", told)}</Button></ButtonRow>
			</View>
		</BottomSheet>
		: null;
}

function ExpeditionMenu({
	secondsLeft, ...props
}: MenuProps & { secondsLeft: number }): ReactNode {
	const timeLeft = props.data.type !== EXPEDITION_DATA_KINDS.FINISHED ? <ReplyCountdown secondsLeft={secondsLeft} /> : null;
	return <Screen>
		<Standing
			emblem={props.data.type === EXPEDITION_DATA_KINDS.CHOICE
				? <ImpatientPet emoji={expeditionPetIcon(props.data.data.pet)} size={PET_EMBLEM_SIZE} />
				: <TwemojiIcon emoji={expeditionPetIcon(props.data.data.pet)} size={PET_EMBLEM_SIZE} />}
			caption={i18n.t("app:pet.eyebrow")}
			title={i18n.t(`app:expedition.titles.${props.data.type}`)}
			subtitle={menuSubtitle(props.data)}
		/>
		<ExpeditionDataDetails data={props.data} />
		<ExpeditionOptions {...props} />
		{timeLeft}
		{props.data.type === EXPEDITION_DATA_KINDS.CHOICE && stayCost(props.data) > 0
			? <Note>{i18n.t("app:expedition.stay.silence", petContext(props.data.data.pet))}</Note>
			: null}
	</Screen>;
}

export function PetExpeditionCollector({
	collector, onChoose, submitting
}: {
	collector: ReactionCollectorCreation; onChoose: (index: number) => void; submitting: boolean;
}): ReactNode {
	const {
		answer, locked, secondsLeft
	} = useCollectorAnswer(collector, onChoose, submitting);
	const choose = (index: number): void => {
		if (locked || index < 0) {
			return;
		}
		answer(index);
	};
	const close = (): void => answer(collector.reactions.findIndex(reaction => reaction.type === EXPEDITION_REACTION_KINDS.CANCEL || reaction.type === EXPEDITION_REACTION_KINDS.CLOSE));
	const [askingToStay, setAskingToStay] = useState(false);
	if (!isExpeditionCollector(collector.data)) {
		return null;
	}
	const loveLost = stayCost(collector.data);
	const stay = (): void => {
		if (loveLost > 0) {
			setAskingToStay(true);
			return;
		}
		close();
	};
	if (collector.data.type === EXPEDITION_DATA_KINDS.PROGRESS) {
		return <BottomSheet onClose={close}>
			<ExpeditionInProgress collector={collector} data={collector.data.data} locked={locked} onChoose={choose} />
			<ReplyCountdown secondsLeft={secondsLeft} />
		</BottomSheet>;
	}
	return <FullScreen onClose={stay}>
		<ExpeditionMenu
			collector={collector}
			data={collector.data}
			locked={locked}
			onChoose={choose}
			onStay={stay}
			secondsLeft={secondsLeft}
		/>
		{collector.data.type === EXPEDITION_DATA_KINDS.CHOICE
			? <StayAtHome pet={collector.data.data.pet} loveLost={loveLost} asked={askingToStay} onBack={(): void => setAskingToStay(false)} onStay={close} />
			: null}
	</FullScreen>;
}
