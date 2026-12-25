import {
	ReactNode, useState
} from "react";
import { View } from "react-native";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	GENERIC_REACTION_KINDS, PET_FEED_DATA_KINDS, PET_FEED_REACTION_KINDS
} from "ws-packets/src/fromServer/collectors";
import { OwnedPet } from "ws-packets/src/objects/OwnedPet";
import { PetFood } from "ws-packets/src/objects/PetFood";
import { useSecondsLeft } from "@/src/collectors/CollectorPrompt";
import { ReplyCountdown } from "@/src/collectors/ReplyCountdown";
import { useCollectorAnswer } from "@/src/collectors/useCollectorAnswer";
import { formatMoney } from "@/src/display/Amounts";
import {
	petIcon, petName
} from "@/src/display/PetDisplay";
import {
	CircleAlert, Clock3, Utensils
} from "@/src/design/FightIcons";
import {
	Screen, StoryNote
} from "@/src/design/Primitives";
import {
	ActionBanner, BackButton, ENTRY_CHEVRONS, ExpandableEntry, ExpandableList, FullScreen, Lock, LockHint, Standing
} from "@/src/design/Sections";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { Theme } from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";
import { AppIcons } from "@/src/AppIcons";
import { i18n } from "@/src/translations/i18n";

const FOOD_EMBLEM_SIZE = 26;
const PET_EMBLEM_SIZE = 34;

const useStyles = createStyles(() => ({
	decision: { marginTop: Theme.spacing.xl }
}));

type PetFeedProps = {
	collector: ReactionCollectorCreation; onChoose: (index: number) => void; submitting: boolean;
};

/** The position in the collector is the answer, so every meal carries the index it was sent at. */
type FeedOption = {
	index: number; food: PetFood; caption: string; soldOut: boolean;
};

function feedOptions(collector: ReactionCollectorCreation): FeedOption[] {
	if (collector.data.type === PET_FEED_DATA_KINDS.PERSONAL) {
		const {
			food, price
		} = collector.data.data;
		const index = collector.reactions.findIndex(reaction => reaction.type === GENERIC_REACTION_KINDS.ACCEPT);
		return index < 0
			? []
			: [
				{
					index, food, caption: formatMoney(price), soldOut: false
				}
			];
	}
	return collector.reactions.flatMap((reaction, index) => reaction.type === PET_FEED_REACTION_KINDS.FOOD
		? [
			{
				index,
				food: reaction.data.food,
				caption: i18n.t("app:pet.feed.storage", {
					amount: reaction.data.amount, max: reaction.data.maxAmount
				}),
				soldOut: reaction.data.amount === 0
			}
		]
		: []);
}

/** A hungry character swallows the next ration themself: worth knowing before serving it. */
function ownerEatsRation({ data }: ReactionCollectorCreation): boolean {
	return (data.type === PET_FEED_DATA_KINDS.GUILD || data.type === PET_FEED_DATA_KINDS.PERSONAL) && data.data.ownerEatsRation === true;
}

function foodName(food: PetFood): string {
	return i18n.t(`models:foods.${food}`, {
		count: 1, context: "capitalized"
	});
}

function FoodEmblem({ food }: { food: PetFood }): ReactNode {
	const icon = AppIcons.getIconOrNull(`foods.${food}`);
	return icon ? <TwemojiIcon emoji={icon} size={FOOD_EMBLEM_SIZE} /> : null;
}

function feedLock(option: FeedOption, expired: boolean): Lock | null {
	if (expired) {
		return {
			reason: i18n.t("app:collector.expired"), icon: Clock3
		};
	}
	return option.soldOut
		? {
			reason: i18n.t("app:pet.feed.errors.emptyStorage"), icon: CircleAlert
		}
		: null;
}

function FeedAction({
	lock, pending, onPress
}: {
	lock: Lock | null; pending: boolean; onPress: () => void;
}): ReactNode {
	return <ActionBanner
		icon={Utensils}
		label={i18n.t("app:pet.care.feed")}
		pending={pending}
		onPress={onPress}
		{...lock ? { lock } : {}}
	/>;
}

/** A food of the list, which unfolds on its button unless it is the only one: the button then stands under it. */
function FeedEntry({
	option, lock, lone, expanded, onToggle, children
}: {
	option: FeedOption; lock: Lock | null; lone: boolean; expanded: boolean; onToggle: () => void; children: ReactNode;
}): ReactNode {
	return <ExpandableEntry
		emblem={<FoodEmblem food={option.food} />}
		label={foodName(option.food)}
		caption={lock && !expanded ? <LockHint inRow lock={lock} /> : option.caption}
		dimmed={Boolean(lock)}
		expanded={expanded}
		{...lone ? { chevron: ENTRY_CHEVRONS.NONE } : {}}
		onToggle={lone ? (): void => undefined : onToggle}
	>{children}</ExpandableEntry>;
}

function FeedMenu({
	collector, pet, onChoose, submitting, onClose
}: PetFeedProps & {
	pet: OwnedPet; onClose: () => void;
}): ReactNode {
	const styles = useStyles();
	const options = feedOptions(collector);
	const [expanded, setExpanded] = useState<number | undefined>();
	const [answered, setAnswered] = useState(false);
	const secondsLeft = useSecondsLeft(collector.endTime);
	const pending = submitting || answered;
	const choose = (index: number): void => {
		setAnswered(true);
		onChoose(index);
	};

	// A lone food needs no picking: its button sits right under it.
	const lone = options.length === 1 ? options[0] : null;
	return <Screen>
		<BackButton label={i18n.t("app:common.back")} onClose={onClose} />
		<Standing
			emblem={<TwemojiIcon emoji={petIcon(pet)} size={PET_EMBLEM_SIZE} />}
			caption={i18n.t("app:pet.eyebrow")}
			title={i18n.t("app:pet.care.feedPet", { pet: petName(pet) })}
		/>
		{ownerEatsRation(collector) ? <StoryNote>{i18n.t("models:alterations.effects.hungry")}</StoryNote> : null}
		<ExpandableList>{options.map(option => <FeedEntry
			key={option.index}
			option={option}
			lock={feedLock(option, secondsLeft === 0)}
			lone={lone !== null}
			expanded={expanded === option.index}
			onToggle={(): void => setExpanded(previous => previous === option.index ? undefined : option.index)}
		>
			<StoryNote>{i18n.t(`app:guildDomain.foodDescriptions.${option.food}`)}</StoryNote>
			<FeedAction lock={feedLock(option, secondsLeft === 0)} pending={pending} onPress={(): void => choose(option.index)} />
		</FeedEntry>)}</ExpandableList>
		{lone ? <View style={styles.decision}><FeedAction lock={feedLock(lone, secondsLeft === 0)} pending={pending} onPress={(): void => choose(lone.index)} /></View> : null}
		<ReplyCountdown secondsLeft={secondsLeft} pending={pending} />
	</Screen>;
}

export function PetFeedCollector(props: PetFeedProps): ReactNode {
	const {
		locked, answer
	} = useCollectorAnswer(props.collector, props.onChoose, props.submitting);
	const close = (): void => {
		const index = props.collector.reactions.findIndex(reaction => reaction.type === GENERIC_REACTION_KINDS.REFUSE);
		answer(index);
	};
	const data = props.collector.data;
	if (data.type !== PET_FEED_DATA_KINDS.GUILD && data.type !== PET_FEED_DATA_KINDS.PERSONAL) {
		return null;
	}
	return <FullScreen onClose={close}>
		<FeedMenu {...props} pet={data.data.pet} onChoose={answer} submitting={locked} onClose={close} />
	</FullScreen>;
}
