import {
	ReactNode, useState
} from "react";
import {
	Text, View
} from "react-native";
import { makeFromClientPacket } from "ws-packets/src/MakePackets";
import {
	HomeChestInfoReq, HomeChestActionReq, HomePlantTransferReq
} from "ws-packets/src/fromClient/HomeReq";
import { HomeChestRes } from "ws-packets/src/fromServer/home/HomeRes";
import {
	CHEST_ACTIONS, PLANT_TRANSFER_ACTIONS, ChestCapacity, HomeChestData, HomeItemSlot, PlayerPlantSlot
} from "ws-packets/src/objects/HomeChest";
import { PlantId } from "ws-packets/src/objects/PlantId";
import { GameClient } from "@/src/networking/GameClient";
import { GAME_ENTITIES } from "@/src/store/GameEntities";
import { useGameQuery } from "@/src/store/useGameQuery";
import {
	HomeMutation, useHomeActions
} from "@/src/store/useHomeActions";
import { GameQueryContent } from "@/src/components/GameQueryContent";
import {
	InventoryItemRow, inventoryItemDetails, inventoryItemEmblem, ITEM_FIGURES
} from "@/src/components/InventoryItemRow";
import {
	Note, SectionHeader
} from "@/src/design/Primitives";
import { SegmentedControl } from "@/src/design/SegmentedControl";
import {
	ActionBanner, ExpandableEntry, ExpandableList, Gauge, Lock, useSectionStyles
} from "@/src/design/Sections";
import {
	Check, CircleAlert
} from "@/src/design/FightIcons";
import { Theme } from "@/src/design/Theme";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";
import { itemDisplayName } from "@/src/collectors/CollectorLabels";
import { plantName } from "@/src/display/Resources";
import { formatNumber } from "@/src/display/Amounts";
import { ItemNature } from "ws-packets/src/objects/ItemNature";
import { i18n } from "@/src/translations/i18n";

const CHEST_VIEWS = ["equipment", "plants"] as const;
type ChestView = typeof CHEST_VIEWS[number];
type ChestSource = "chest" | "inventory";
type ChestActions = {
	pending: boolean; submit: (action: HomeMutation) => Promise<void>;
};
type CarriedPlant = PlayerPlantSlot & { plantId: PlantId };
type CategoryKey = keyof ChestCapacity;

/** Item categories by their number on the wire. */
const CATEGORY_KEYS: readonly CategoryKey[] = [
	"weapon",
	"armor",
	"potion",
	"object"
];

const useStyles = createStyles(colors => ({
	capacities: {
		borderRadius: Theme.radius, backgroundColor: colors.paper, overflow: "hidden"
	}
}));

function countOf(items: HomeItemSlot[], category: number): number {
	return items.filter(item => item.category === category).length;
}

/** Core refuses a deposit into a full chest row, and a withdrawal into a full inventory row: said before the press, swapping stays possible. */
function transferLock(item: HomeItemSlot, source: ChestSource, data: HomeChestData): Lock | undefined {
	const key = CATEGORY_KEYS[item.category];
	if (!key) {
		return undefined;
	}
	if (source === "inventory" && data.slotsPerCategory[key] === 0) {
		return {
			reason: i18n.t("app:homeChest.locks.noRoomYet"), icon: CircleAlert
		};
	}
	const fitsRemedyPocket = "nature" in item.details && item.details.nature === ItemNature.REMEDY && data.inventoryCapacity.remedyPocketFree;
	const full = source === "chest"
		? !fitsRemedyPocket && countOf(data.depositableItems, item.category) >= data.inventoryCapacity[key]
		: countOf(data.chestItems, item.category) >= data.slotsPerCategory[key];
	return full
		? {
			reason: i18n.t(source === "chest" ? "app:homeChest.locks.inventoryFull" : "app:homeChest.locks.chestFull"), icon: CircleAlert
		}
		: undefined;
}

/** An item names its own transfers: a window over the chest would hide what is being moved. */
function ChestItem({
	item, source, data, location, actions, expanded, onToggle
}: {
	item: HomeItemSlot;
	source: ChestSource;
	data: HomeChestData;
	location: string;
	actions: ChestActions;
	expanded: boolean;
	onToggle: () => void;
}): ReactNode {
	const sectionStyles = useSectionStyles();
	const action = source === "chest" ? CHEST_ACTIONS.WITHDRAW : CHEST_ACTIONS.DEPOSIT;
	const swappable = (source === "chest" ? data.depositableItems : data.chestItems).filter(other => other.category === item.category);
	const lock = transferLock(item, source, data);
	const submit = (request: HomeChestActionReq): void => {
		onToggle();
		actions.submit({
			kind: "item", request
		}).catch(console.error);
	};
	return <ExpandableEntry
		emblem={inventoryItemEmblem(item.details)}
		label={itemDisplayName(item.details)}
		caption={inventoryItemDetails(item.details, ITEM_FIGURES.OWN)}
		end={<Text style={sectionStyles.caption}>{location}</Text>}
		dimmed={actions.pending}
		expanded={expanded}
		onToggle={onToggle}
	>
		<ActionBanner
			icon={Check}
			label={i18n.t(`app:homeChest.actions.${action}`)}
			pending={actions.pending}
			{...lock ? { lock } : {}}
			onPress={(): void => submit(makeFromClientPacket(HomeChestActionReq, {
				action, slot: item.slot, itemCategory: item.category, chestSlot: -1
			}))}
		/>
		{swappable.length
			? <>
				<SectionHeader>{i18n.t("app:homeChest.swapWith")}</SectionHeader>
				{swappable.map(other => <InventoryItemRow
					key={other.slot}
					item={other.details}
					location={i18n.t("app:homeChest.actions.swap")}
					disabled={actions.pending}
					onPress={(): void => submit(makeFromClientPacket(HomeChestActionReq, {
						action: CHEST_ACTIONS.SWAP,
						itemCategory: item.category,
						slot: source === "chest" ? other.slot : item.slot,
						chestSlot: source === "chest" ? item.slot : other.slot
					}))}
				/>)}
			</>
			: null}
	</ExpandableEntry>;
}

/** How full each row of the chest is, at the top: what decides whether a deposit fits. */
function ChestCapacities({ data }: { data: HomeChestData }): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const rows = CATEGORY_KEYS
		.map((key, category) => ({
			key, used: countOf(data.chestItems, category), capacity: data.slotsPerCategory[key]
		}))
		.filter(row => row.capacity > 0);
	return <View style={styles.capacities} testID="chest-capacities">
		{rows.map(row => <Gauge
			key={row.key}
			label={i18n.t(`items:${row.key}`, { count: row.capacity })}
			value={`${formatNumber(row.used)} / ${formatNumber(row.capacity)}`}
			ratio={row.used / row.capacity}
			color={colors.gold}
		/>)}
	</View>;
}

function ChestEquipment({
	data, actions
}: {
	data: HomeChestData; actions: ChestActions;
}): ReactNode {
	const [openKey, setOpenKey] = useState<string>();
	const entry = (item: HomeItemSlot, source: ChestSource, location: string): ReactNode => {
		const key = `${source}-${item.category}-${item.slot}`;
		return <ChestItem
			key={key}
			item={item}
			source={source}
			data={data}
			location={location}
			actions={actions}
			expanded={openKey === key}
			onToggle={(): void => setOpenKey(openKey === key ? undefined : key)}
		/>;
	};
	return <>
		<ChestCapacities data={data} />
		<SectionHeader>{i18n.t("app:homeChest.chest")}</SectionHeader>
		<ExpandableList>{data.chestItems.length
			? data.chestItems.map(item => entry(item, "chest", i18n.t("app:homeChest.slot", { slot: item.slot })))
			: <Note>{i18n.t("app:homeChest.emptyChest")}</Note>}</ExpandableList>
		<SectionHeader>{i18n.t("app:homeChest.inventory")}</SectionHeader>
		<ExpandableList>{data.depositableItems.length
			? data.depositableItems.map(item => entry(item, "inventory", i18n.t(item.slot === 0 ? "app:equipment.equipped" : "app:equipment.slot", { slot: item.slot })))
			: <Note>{i18n.t("app:homeChest.emptyInventory")}</Note>}</ExpandableList>
	</>;
}

function PlantTransfer({
	plantId, caption, location, request, lock, actions, expanded, onToggle
}: {
	plantId: PlantId;
	caption: string;
	location: string;
	request: HomePlantTransferReq;
	lock: Lock | undefined;
	actions: ChestActions;
	expanded: boolean;
	onToggle: () => void;
}): ReactNode {
	const sectionStyles = useSectionStyles();
	return <ExpandableEntry
		label={plantName(plantId)}
		caption={caption}
		end={<Text style={sectionStyles.caption}>{location}</Text>}
		dimmed={actions.pending}
		expanded={expanded}
		onToggle={onToggle}
	>
		<ActionBanner
			icon={Check}
			label={location}
			pending={actions.pending}
			{...lock ? { lock } : {}}
			onPress={(): void => {
				onToggle();
				actions.submit({
					kind: "plant", request
				}).catch(console.error);
			}}
		/>
	</ExpandableEntry>;
}

function ChestPlants({
	data, actions
}: {
	data: HomeChestData; actions: ChestActions;
}): ReactNode {
	const [openKey, setOpenKey] = useState<string>();
	const carried = data.playerPlantSlots?.filter((plant): plant is CarriedPlant => plant.plantId !== 0) ?? [];
	const stored = data.plantStorage ?? [];
	const noSlotLock = data.playerPlantSlots && carried.length >= data.playerPlantSlots.length
		? {
			reason: i18n.t("app:homeChest.errors.noEmptySlot"), icon: CircleAlert
		}
		: undefined;
	const storageLock = (plantId: PlantId): Lock | undefined => stored.some(plant => plant.plantId === plantId && plant.quantity >= plant.maxCapacity)
		? {
			reason: i18n.t("app:homeChest.errors.storageFull"), icon: CircleAlert
		}
		: undefined;
	const toggle = (key: string) => (): void => setOpenKey(openKey === key ? undefined : key);
	return <>
		<SectionHeader>{i18n.t("app:homeChest.chest")}</SectionHeader>
		<ExpandableList>{stored.length
			? stored.map(plant => <PlantTransfer
				key={`stored-${plant.plantId}`}
				plantId={plant.plantId}
				caption={i18n.t("app:equipment.capacity", {
					count: plant.quantity, max: plant.maxCapacity
				})}
				location={i18n.t("app:homeChest.actions.plantWithdraw")}
				request={makeFromClientPacket(HomePlantTransferReq, {
					action: PLANT_TRANSFER_ACTIONS.WITHDRAW, plantId: plant.plantId, playerSlot: 0
				})}
				lock={noSlotLock}
				actions={actions}
				expanded={openKey === `stored-${plant.plantId}`}
				onToggle={toggle(`stored-${plant.plantId}`)}
			/>)
			: <Note>{i18n.t("app:homeChest.noStoredPlants")}</Note>}</ExpandableList>
		<SectionHeader>{i18n.t("app:homeChest.inventory")}</SectionHeader>
		<ExpandableList>{carried.length
			? carried.map(plant => <PlantTransfer
				key={`carried-${plant.slot}`}
				plantId={plant.plantId}
				caption={i18n.t("app:inventory.plantSlot", { slot: plant.slot })}
				location={i18n.t("app:homeChest.actions.plantDeposit")}
				request={makeFromClientPacket(HomePlantTransferReq, {
					action: PLANT_TRANSFER_ACTIONS.DEPOSIT, plantId: 0, playerSlot: plant.slot
				})}
				lock={storageLock(plant.plantId)}
				actions={actions}
				expanded={openKey === `carried-${plant.slot}`}
				onToggle={toggle(`carried-${plant.slot}`)}
			/>)
			: <Note>{i18n.t("app:inventory.noPlants")}</Note>}</ExpandableList>
		{data.plantMaxCapacity === undefined ? null : <Note>{i18n.t("app:homeChest.plantCapacity", { count: data.plantMaxCapacity })}</Note>}
	</>;
}

const CHEST_LISTS = {
	equipment: ChestEquipment, plants: ChestPlants
} satisfies Record<ChestView, (props: {
	data: HomeChestData; actions: ChestActions;
}) => ReactNode>;

/** One tab of the chest, with the word about its own last transfer: the other tab does not repeat it. */
function ChestTab({
	view, data
}: {
	view: ChestView; data: HomeChestData;
}): ReactNode {
	const {
		pending, message, submit
	} = useHomeActions();
	const List = CHEST_LISTS[view];
	return <>
		{message ? <Note>{message}</Note> : null}
		<List data={data} actions={{
			pending, submit
		}} />
	</>;
}

function ChestContent({ data }: { data: HomeChestData }): ReactNode {
	const [view, setView] = useState<ChestView>("equipment");
	return <>
		<SegmentedControl options={CHEST_VIEWS.map(value => ({
			value, label: i18n.t(`app:homeChest.views.${value}`)
		}))} value={view} onChange={setView} label={i18n.t("app:homeChest.title")} />
		<ChestTab key={view} view={view} data={data} />
	</>;
}

export function HomeChest(): ReactNode {
	const state = useGameQuery(GAME_ENTITIES.HOME_CHEST, () => GameClient.request(makeFromClientPacket(HomeChestInfoReq, {}), HomeChestRes));
	return <GameQueryContent state={state} entity={GAME_ENTITIES.HOME_CHEST}>{packet => packet.success ? <ChestContent data={packet.data} /> : <Note>{i18n.t("app:homeChest.unavailable")}</Note>}</GameQueryContent>;
}
