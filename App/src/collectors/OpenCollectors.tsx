import {
	Fragment, ReactNode, useLayoutEffect, useRef, useState
} from "react";
import { View } from "react-native";
import { useCollectors } from "@/src/collectors/CollectorsContext";
import { CollectorPrompt } from "@/src/collectors/CollectorPrompt";
import {
	isAdventureCollector, isFoundItemCollector, isGuildShopCollector, isRespawnCollector
} from "@/src/collectors/CollectorRouting";
import { useAdventureTelling } from "@/src/components/UnlockCelebration";
import {
	ItemAcceptCollector, ItemChoiceCollector
} from "@/src/collectors/ItemRewardCollector";
import {
	FULL_SCREEN_KINDS, FullScreen
} from "@/src/design/Sections";
import { BottomSheet } from "@/src/design/BottomSheet";
import { PassingMessageContext } from "@/src/design/ToastQueue";
import { Theme } from "@/src/design/Theme";
import {
	CLASSES_DATA_KINDS, DAILY_BONUS_DATA_KINDS, DEFENSE_DATA_KINDS, DRINK_DATA_KINDS, EQUIP_DATA_KINDS, EXPEDITION_DATA_KINDS, ITEM_DATA_KINDS, PET_FEED_DATA_KINDS,
	PET_MANAGEMENT_DATA_KINDS, SELL_DATA_KINDS, GUILD_DATA_KINDS, FIGHT_DATA_KINDS, ReactionCollectorDataKind, PLAYER_UTILITY_DATA_KINDS
} from "ws-packets/src/fromServer/collectors";
import { EquipCollector } from "@/src/collectors/EquipCollector";
import { SellCollector } from "@/src/collectors/SellCollector";
import {
	useEquippedItemOutcome, useFoundItemOutcome, useInventoryOutcome
} from "@/src/store/useInventoryOutcome";
import { InventoryOutcome } from "@/src/collectors/InventoryOutcome";
import { ConsumableCollector } from "@/src/collectors/ConsumableCollector";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import { ClassesCollector } from "@/src/collectors/ClassesCollector";
import { ClassOutcome } from "@/src/collectors/ClassOutcome";
import { useClassOutcome } from "@/src/store/useClassOutcome";
import { DefenseCollector } from "@/src/collectors/DefenseCollector";
import { DefenseOutcome } from "@/src/collectors/DefenseOutcome";
import { useDefenseOutcome } from "@/src/store/useDefenseOutcome";
import { HomePurchaseOutcome } from "@/src/collectors/HomePurchaseOutcome";
import { useHomePurchaseOutcome } from "@/src/store/useHomePurchaseOutcome";
import { ItemUpgradeOutcome } from "@/src/collectors/ItemUpgradeOutcome";
import { useItemUpgradeOutcome } from "@/src/store/useItemUpgradeOutcome";
import { ItemRecycleOutcome } from "@/src/collectors/ItemRecycleOutcome";
import { useItemRecycleOutcome } from "@/src/store/useItemRecycleOutcome";
import { EnchanterDisenchantOutcome } from "@/src/collectors/EnchanterDisenchantOutcome";
import { useEnchanterDisenchantOutcome } from "@/src/store/useEnchanterDisenchantOutcome";
import { EnchantmentTransferOutcome } from "@/src/collectors/EnchantmentTransferOutcome";
import { useEnchantmentTransferOutcome } from "@/src/store/useEnchantmentTransferOutcome";
import { HomeBedOutcome } from "@/src/collectors/HomeBedOutcome";
import { ApartmentRentOutcome } from "@/src/collectors/ApartmentRentOutcome";
import { useApartmentRentOutcome } from "@/src/store/useApartmentRentOutcome";
import { useHomeBedOutcome } from "@/src/store/useHomeBedOutcome";
import { CityServiceOutcome } from "@/src/collectors/CityServiceOutcome";
import { useCityServiceOutcome } from "@/src/store/useCityServiceOutcome";
import { InnOutcome } from "@/src/collectors/InnOutcome";
import { useInnOutcome } from "@/src/store/useInnOutcome";
import { NotEnoughMoneyOutcome } from "@/src/collectors/NotEnoughMoneyOutcome";
import { useNotEnoughMoneyOutcome } from "@/src/store/useNotEnoughMoneyOutcome";
import { usePetFeedOutcome } from "@/src/store/usePetFeedOutcome";
import { PetFeedCollector } from "@/src/collectors/PetFeedCollector";
import { PetFeedOutcome } from "@/src/collectors/PetFeedOutcome";
import { PetExpeditionCollector } from "@/src/collectors/PetExpeditionCollector";
import { useExpeditionOutcome } from "@/src/store/useExpeditionOutcome";
import { PetExpeditionOutcome } from "@/src/collectors/PetExpeditionOutcome";
import { PetManagementCollector } from "@/src/collectors/PetManagementCollector";
import { PetSellCollector } from "@/src/collectors/PetSellCollector";
import { PetManagementOutcome } from "@/src/collectors/PetManagementOutcome";
import { usePetManagementOutcome } from "@/src/store/usePetManagementOutcome";
import { GuildCreateCollector } from "@/src/collectors/GuildCreateCollector";
import { GuildFoundingCollector } from "@/src/collectors/GuildFoundingCollector";
import { GuildOutcome } from "@/src/collectors/GuildOutcome";
import { useGuildOutcome } from "@/src/store/useGuildOutcome";
import { useGuildDomainOutcome } from "@/src/store/useGuildDomainOutcome";
import { GuildDomainOutcome } from "@/src/collectors/GuildDomainOutcome";
import { FightSession } from "@/src/collectors/FightCollector";
import { FightConfirmCollector } from "@/src/collectors/FightConfirmCollector";
import { useLeagueRewardOutcome } from "@/src/store/useLeagueRewardOutcome";
import { LeagueRewardOutcome } from "@/src/collectors/LeagueRewardOutcome";
import {
	PlayerUtilityCollector, PlayerUtilityOutcome
} from "@/src/collectors/PlayerUtilityCollector";
import { useDeclareOutcomeShown } from "@/src/store/OutcomeShownStore";
import { usePlayerUtilityOutcome } from "@/src/store/usePlayerUtilityOutcome";
import { createStyles } from "@/src/design/ThemeContext";

const useStyles = createStyles(colors => ({
	container: {
		paddingHorizontal: Theme.spacing.xl, paddingBottom: Theme.spacing.md, backgroundColor: colors.wash
	}
}));

type ActiveCollectorProps = {
	collector: ReactionCollectorCreation; onChoose: (index: number) => void; submitting: boolean;
};

const COLLECTOR_COMPONENTS: Partial<Record<ReactionCollectorDataKind, (props: ActiveCollectorProps) => ReactNode>> = {
	[PLAYER_UTILITY_DATA_KINDS.UNLOCK]: PlayerUtilityCollector,
	[PLAYER_UTILITY_DATA_KINDS.BOAT]: PlayerUtilityCollector,
	[FIGHT_DATA_KINDS.CONFIRM]: FightConfirmCollector,
	[GUILD_DATA_KINDS.INVITE]: GuildCreateCollector,
	[GUILD_DATA_KINDS.MEMBER]: GuildCreateCollector,
	[GUILD_DATA_KINDS.DESCRIPTION]: GuildCreateCollector,
	[GUILD_DATA_KINDS.LEAVE]: GuildCreateCollector,
	[GUILD_DATA_KINDS.CREATE]: GuildFoundingCollector,
	[PET_MANAGEMENT_DATA_KINDS.TRANSFER]: PetManagementCollector,
	[PET_MANAGEMENT_DATA_KINDS.SELL]: PetSellCollector,
	[PET_MANAGEMENT_DATA_KINDS.FREE_SELECT]: PetManagementCollector,
	[PET_MANAGEMENT_DATA_KINDS.FREE_CONFIRM]: PetManagementCollector,
	[EXPEDITION_DATA_KINDS.CHOICE]: PetExpeditionCollector,
	[EXPEDITION_DATA_KINDS.PROGRESS]: PetExpeditionCollector,
	[EXPEDITION_DATA_KINDS.FINISHED]: PetExpeditionCollector,
	[PET_FEED_DATA_KINDS.GUILD]: PetFeedCollector,
	[PET_FEED_DATA_KINDS.PERSONAL]: PetFeedCollector,
	[CLASSES_DATA_KINDS.COLLECTOR]: ClassesCollector,
	[DEFENSE_DATA_KINDS.COLLECTOR]: DefenseCollector,
	[SELL_DATA_KINDS.COLLECTOR]: SellCollector,
	[DAILY_BONUS_DATA_KINDS.COLLECTOR]: ConsumableCollector,
	[DRINK_DATA_KINDS.COLLECTOR]: ConsumableCollector
};

function InventoryCollector({
	collector, onChoose, submitting
}: ActiveCollectorProps): ReactNode {
	if (collector.data.type === EQUIP_DATA_KINDS.COLLECTOR) {
		return <EquipCollector collector={{
			...collector, data: collector.data
		}} onChoose={onChoose} submitting={submitting} />;
	}
	const Component = COLLECTOR_COMPONENTS[collector.data.type];
	if (Component) {
		return <Component collector={collector} onChoose={onChoose} submitting={submitting} />;
	}

	// A question without a screen of its own still arrives in a proper frame, answered from its list.
	return <BottomSheet onClose={(): void => undefined}>
		<CollectorPrompt collector={collector} onChoose={onChoose} submitting={submitting} />
	</BottomSheet>;
}

/**
 * Shows every collector waiting for an answer, wherever the player is.
 *
 * A collector is not tied to the screen that opened it, and the server may open one on its own, so
 * it is rendered above the tabs rather than inside a screen.
 */
function PendingOutcome<Outcome>({
	state, Content
}: {
	state: {
		outcome: Outcome | null; clear: () => void;
	};
	Content: (props: {
		outcome: Outcome; onContinue: () => void;
	}) => ReactNode;
}): ReactNode {
	const { outcome } = state;
	const latest = useRef(outcome);
	useLayoutEffect(() => {
		latest.current = outcome;
	}, [outcome]);

	// A message that leaves as a newer result takes its place must not take that one away.
	const settle = (): void => {
		if (latest.current === outcome) {
			state.clear();
		}
	};
	return outcome === null ? null : <Content outcome={outcome} onContinue={settle} />;
}

/**
 * A found item must be kept, swapped or left before anything else, wherever it was found: it holds the
 * whole screen, once the result that brought it (an expedition, an event) has been read.
 */
function FoundItemCollector({ waiting }: { waiting: boolean }): ReactNode {
	const {
		open, react, isAnswerPending
	} = useCollectors();
	if (waiting) {
		return null;
	}
	const collector = open.find(isFoundItemCollector);
	if (!collector) {
		return null;
	}
	const Component = collector.data.type === ITEM_DATA_KINDS.CHOICE ? ItemChoiceCollector : ItemAcceptCollector;

	// The find must be kept or left: there is no backing out of the question.
	return <FullScreen onClose={(): void => undefined} kind={FULL_SCREEN_KINDS.BLOCKING}>
		<Component collector={collector} onChoose={(reactionIndex): void => react(collector.id, reactionIndex)} submitting={isAnswerPending(collector.id)} />
	</FullScreen>;
}

type OutcomeEntry = {
	state: { outcome: unknown }; node: ReactNode;
};

/**
 * The result to read now: the first of the list, unless a window is already open, which stays until it is closed.
 * A message that leaves by itself gives way instead.
 */
function useCurrentOutcome(outcomes: OutcomeEntry[]): {
	current: OutcomeEntry | undefined; index: number; setPassing: (passing: boolean) => void;
} {
	const [shown, setShown] = useState(-1);
	const [passing, setPassing] = useState(false);
	const held = !passing && outcomes[shown]?.state.outcome != null;
	const next = held ? shown : outcomes.findIndex(entry => entry.state.outcome !== null);
	if (next !== shown) {
		setShown(next);
	}
	return {
		current: outcomes[next], index: next, setPassing
	};
}

function PendingOutcomes(): ReactNode {
	const inventoryOutcome = useInventoryOutcome();
	const equippedItem = useEquippedItemOutcome();
	const telling = useAdventureTelling();
	const foundItem = useFoundItemOutcome(telling);
	const classOutcome = useClassOutcome();
	const defenseOutcome = useDefenseOutcome();
	const homePurchase = useHomePurchaseOutcome();
	const itemUpgrade = useItemUpgradeOutcome();
	const itemRecycle = useItemRecycleOutcome();
	const enchanterDisenchant = useEnchanterDisenchantOutcome();
	const enchantmentTransfer = useEnchantmentTransferOutcome();
	const innOutcome = useInnOutcome();
	const cityService = useCityServiceOutcome();
	const homeBed = useHomeBedOutcome();
	const apartmentRent = useApartmentRentOutcome();
	const notEnoughMoney = useNotEnoughMoneyOutcome();
	const feedOutcome = usePetFeedOutcome();
	const expeditionOutcome = useExpeditionOutcome();
	const managementOutcome = usePetManagementOutcome();
	const guildOutcome = useGuildOutcome();
	const domainOutcome = useGuildDomainOutcome();
	const leagueOutcome = useLeagueRewardOutcome();
	const utilityOutcome = usePlayerUtilityOutcome();

	// iOS presents one modal at a time: when an action yields several results, they are read one after the other.
	const outcomes: OutcomeEntry[] = [
		{
			state: utilityOutcome, node: <PendingOutcome state={utilityOutcome} Content={PlayerUtilityOutcome} />
		},
		{
			state: leagueOutcome, node: <PendingOutcome state={leagueOutcome} Content={LeagueRewardOutcome} />
		},
		{
			state: domainOutcome, node: <PendingOutcome state={domainOutcome} Content={GuildDomainOutcome} />
		},
		{
			state: guildOutcome, node: <PendingOutcome state={guildOutcome} Content={GuildOutcome} />
		},
		{
			state: managementOutcome, node: <PendingOutcome state={managementOutcome} Content={PetManagementOutcome} />
		},
		{
			state: expeditionOutcome, node: <PendingOutcome state={expeditionOutcome} Content={PetExpeditionOutcome} />
		},
		{
			state: feedOutcome, node: <PendingOutcome state={feedOutcome} Content={PetFeedOutcome} />
		},
		{
			state: classOutcome, node: <PendingOutcome state={classOutcome} Content={ClassOutcome} />
		},
		{
			state: defenseOutcome, node: <PendingOutcome state={defenseOutcome} Content={DefenseOutcome} />
		},
		{
			state: homePurchase, node: <PendingOutcome state={homePurchase} Content={HomePurchaseOutcome} />
		},
		{
			state: itemUpgrade, node: <PendingOutcome state={itemUpgrade} Content={ItemUpgradeOutcome} />
		},
		{
			state: itemRecycle, node: <PendingOutcome state={itemRecycle} Content={ItemRecycleOutcome} />
		},
		{
			state: enchanterDisenchant, node: <PendingOutcome state={enchanterDisenchant} Content={EnchanterDisenchantOutcome} />
		},
		{
			state: enchantmentTransfer, node: <PendingOutcome state={enchantmentTransfer} Content={EnchantmentTransferOutcome} />
		},
		{
			state: cityService, node: <PendingOutcome state={cityService} Content={CityServiceOutcome} />
		},
		{
			state: innOutcome, node: <PendingOutcome state={innOutcome} Content={InnOutcome} />
		},
		{
			state: homeBed, node: <PendingOutcome state={homeBed} Content={HomeBedOutcome} />
		},
		{
			state: apartmentRent, node: <PendingOutcome state={apartmentRent} Content={ApartmentRentOutcome} />
		},
		{
			state: notEnoughMoney, node: <PendingOutcome state={notEnoughMoney} Content={NotEnoughMoneyOutcome} />
		},
		{
			state: inventoryOutcome, node: <PendingOutcome state={inventoryOutcome} Content={InventoryOutcome} />
		},
		{
			state: equippedItem, node: <PendingOutcome state={equippedItem} Content={InventoryOutcome} />
		},
		{
			state: foundItem, node: <PendingOutcome state={foundItem} Content={InventoryOutcome} />
		}
	];
	const {
		current, index, setPassing
	} = useCurrentOutcome(outcomes);
	useDeclareOutcomeShown(current !== undefined);

	// A small or big event that brought the item is told first: the player learns why before choosing.
	return <>
		<PassingMessageContext.Provider value={setPassing}>
			{/* Two results are never one component showing something else: the first one has to know it left. */}
			<Fragment key={index}>{current?.node ?? null}</Fragment>
		</PassingMessageContext.Provider>
		<FoundItemCollector waiting={current !== undefined || telling} />
	</>;
}

/** Collectors a screen of the app already shows where they belong. */
function hasItsOwnScreen(collector: ReactionCollectorCreation): boolean {
	return isAdventureCollector(collector)
		|| isGuildShopCollector(collector)
		|| isRespawnCollector(collector)
		|| collector.data.type === FIGHT_DATA_KINDS.ACTION;
}

export function OpenCollectors(): ReactNode {
	const styles = useStyles();
	const {
		open, react, isAnswerPending
	} = useCollectors();
	const fallbackCollectors = open.filter(collector => !hasItsOwnScreen(collector));
	return <>
		<FightSession />
		<PendingOutcomes />
		{fallbackCollectors.length > 0
			? <View style={styles.container}>
				{fallbackCollectors.map(collector => (
					<InventoryCollector
						key={collector.id}
						collector={collector}
						onChoose={(reactionIndex): void => react(collector.id, reactionIndex)}
						submitting={isAnswerPending(collector.id)}
					/>
				))}
			</View>
			: null}
	</>;
}
