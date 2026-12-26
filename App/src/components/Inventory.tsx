import {
	Fragment, ReactNode, useState
} from "react";
import { InventoryRes } from "ws-packets/src/fromServer/inventory/InventoryRes";
import { MaterialQuantity } from "ws-packets/src/objects/MaterialQuantity";
import { InventoryItemRow } from "@/src/components/InventoryItemRow";
import { InventoryItemCard } from "@/src/components/InventoryItemCard";
import { ItemNature } from "ws-packets/src/objects/ItemNature";
import { SupportItem } from "ws-packets/src/objects/SupportItem";
import { i18n } from "@/src/translations/i18n";
import { AppIcons } from "@/src/AppIcons";
import {
	EQUIPPED_SLOT, InventoryItem, InventoryItemActions, itemActions, ItemKind, ITEM_ACTIONS, useInventoryItemActions
} from "@/src/store/useInventoryItemActions";
import {
	EmptyState, Note, SectionHeader
} from "@/src/design/Primitives";
import { SegmentedControl } from "@/src/design/SegmentedControl";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { useExpandedEntry } from "@/src/design/useExpandedEntry";
import {
	Clock3, Telescope
} from "@/src/design/FightIcons";
import { SkyObservationSheet } from "@/src/components/SkyObservation";
import {
	ownsTelescope, useSkyObservation
} from "@/src/store/useSkyObservation";
import { formatNumber } from "@/src/display/Amounts";
import {
	formatDurationMinutes, givesDailyBonus, MILLISECONDS_PER_MINUTE
} from "@/src/display/ItemEffects";
import {
	materialName, plantName, sortByMaterialName
} from "@/src/display/Resources";
import {
	ActionBanner, ActionStack, EntryRow, ExpandableList, Fact, Lock
} from "@/src/design/Sections";
import { useCurrentTime } from "@/src/store/useCurrentTime";
import { CLAIMABLES_TICK_MS } from "@/src/store/useClaimables";

export type InventoryData = NonNullable<InventoryRes["data"]>;
type InventoryArtifacts = Pick<InventoryRes, "hasTalisman" | "hasCloneTalisman" | "hasRemoteHarvestTalisman" | "hasVeilTalisman" | "specialItems">;
type InventoryView = "equipped" | "reserve" | "materials" | "plants";
type InventoryCategory = {
	equipped: ItemKind; reserve: "backupWeapons" | "backupArmors" | "backupPotions" | "backupObjects"; slots: keyof InventoryData["slots"]; icon: string;
};

const EQUIPPED_SLOT_COUNT = 1;

/** The pocket has no numbered place: this one only tells its row apart from the others. */
const REMEDY_POCKET_SLOT = -1;

/** The same emoji the Discord inventory uses, so the two front ends name a category the same way. */
const VIEW_ICONS: Record<InventoryView, string> = {
	equipped: "itemCategories.0",
	reserve: "inventory.stock",
	materials: "inventory.materials",
	plants: "city.homeUpgrades.garden"
};
const INVENTORY_VIEWS: InventoryView[] = [
	"equipped",
	"reserve",
	"materials",
	"plants"
];
const CATEGORIES: InventoryCategory[] = [
	{
		equipped: "weapon", reserve: "backupWeapons", slots: "weapons", icon: "itemCategories.0"
	},
	{
		equipped: "armor", reserve: "backupArmors", slots: "armors", icon: "itemCategories.1"
	},
	{
		equipped: "potion", reserve: "backupPotions", slots: "potions", icon: "itemCategories.2"
	},
	{
		equipped: "object", reserve: "backupObjects", slots: "objects", icon: "itemCategories.3"
	}
];

function reserveCapacity(data: InventoryData, category: InventoryCategory): number {
	return Math.max(0, data.slots[category.slots] - EQUIPPED_SLOT_COUNT);
}

/** A section title wearing the emoji of what it holds, the way the Discord inventory does. */
function CategoryHeader({
	category, count, first, hint
}: {
	category: InventoryCategory;
	count: number;
	first: boolean;
	hint?: string;
}): ReactNode {
	return <SectionHeader
		icon={AppIcons.getIconOrNull(category.icon) ?? undefined}
		first={first}
		{...hint === undefined ? {} : { action: { hint } }}
	>{i18n.t(`items:${category.equipped}`, { count })}</SectionHeader>;
}

function InventoryEquipment({
	data, rows
}: {
	data: InventoryData; rows: ItemRows;
}): ReactNode {
	return CATEGORIES.map((category, index) => <Fragment key={category.equipped}>
		<CategoryHeader category={category} count={1} first={index === 0} />
		<ExpandableList>{rows.render(
			{
				item: data[category.equipped], kind: category.equipped, slot: EQUIPPED_SLOT, equipped: true
			},
			category
		)}</ExpandableList>
	</Fragment>);
}

/** The pocket only a remedy fits in, and the first doses still waiting for a free place. */
function RemedyPocket({
	data, rows
}: {
	data: InventoryData; rows: ItemRows;
}): ReactNode {
	const {
		remedyPocket, pendingDoses
	} = data;
	return <>
		<SectionHeader icon={AppIcons.getIconOrNull(`itemNatures.${ItemNature.REMEDY}`) ?? undefined}>{i18n.t("app:inventory.remedyPocket")}</SectionHeader>
		<ExpandableList>{remedyPocket
			? rows.renderPocket(remedyPocket)
			: <EmptyState>{i18n.t("app:inventory.emptyRemedyPocket")}</EmptyState>}
		</ExpandableList>
		{pendingDoses > 0 ? <Note>{i18n.t("app:inventory.pendingDoses", { count: pendingDoses })}</Note> : null}
	</>;
}

function InventoryReserve({
	data, rows
}: {
	data: InventoryData; rows: ItemRows;
}): ReactNode {
	return CATEGORIES.map((category, index) => {
		const items = [...data[category.reserve]].sort((first, second) => first.slot - second.slot);
		const maximum = reserveCapacity(data, category);
		return <Fragment key={category.equipped}>
			<CategoryHeader
				category={category}
				count={maximum}
				first={index === 0}
				hint={i18n.t("app:profile.formats.progress", {
					value: items.length, max: maximum
				})}
			/>
			<ExpandableList>{items.length > 0
				? items.map(item => <Fragment key={item.slot}>{rows.render(
					{
						item: item.display,
						kind: category.equipped,
						slot: item.slot,
						equipped: false,
						...data[category.equipped].id === 0 ? {} : { worn: data[category.equipped] },
						..."sellPrice" in item ? { sellPrice: item.sellPrice } : {}
					},
					category
				)}</Fragment>)
				: <EmptyState>{i18n.t(maximum > 0 ? "app:equipment.emptyReserve" : "app:equipment.noReserve")}</EmptyState>}
			</ExpandableList>
		</Fragment>;
	});
}

function InventoryMaterials({ materials }: { materials: MaterialQuantity[] }): ReactNode {
	return <>
		<SectionHeader first action={{ hint: formatNumber(materials.length) }}>{i18n.t("app:inventory.views.materials")}</SectionHeader>
		<ExpandableList>{materials.length > 0
			? sortByMaterialName(materials).map(material => <Fact key={material.materialId} label={materialName(material.materialId)} value={formatNumber(material.quantity)} />)
			: <EmptyState>{i18n.t("app:inventory.noMaterials")}</EmptyState>}
		</ExpandableList>
	</>;
}

type CarriedPlants = NonNullable<InventoryData["plants"]>;

/** The seed waiting to be planted is kept apart from the plants, the way Discord lists it in its own field. */
function InventorySeed({ seed }: { seed: CarriedPlants["seed"] }): ReactNode {
	return <>
		<SectionHeader first icon={AppIcons.getIconOrNull("city.homeUpgrades.garden") ?? undefined}>{i18n.t("app:inventory.seed")}</SectionHeader>
		<ExpandableList>{seed
			? <Fact label={plantName(seed)} />
			: <EmptyState>{i18n.t("app:inventory.noSeed")}</EmptyState>}
		</ExpandableList>
	</>;
}

/** The plants carried and how many slots they fill: a slot is only a place, so its number is not shown. */
function InventoryCarriedPlants({ plants }: { plants: CarriedPlants }): ReactNode {
	return <>
		<SectionHeader
			icon={AppIcons.getIconOrNull("shopItems.plantSlotExtension") ?? undefined}
			action={{ hint: i18n.t("app:profile.formats.progress", {
				value: plants.plantSlots.length, max: plants.maxPlantSlots
			}) }}
		>{i18n.t("app:inventory.views.plants")}</SectionHeader>
		<ExpandableList>{plants.plantSlots.length > 0
			? plants.plantSlots.map(plant => <Fact key={plant.slot} label={plantName(plant.plantId)} />)
			: <EmptyState>{i18n.t("app:inventory.noCarriedPlants")}</EmptyState>}
		</ExpandableList>
		{plants.linkedToHomeStorage ? <Note>{i18n.t("commands:inventory.plantsLinkedToHomeStorage")}</Note> : null}
	</>;
}

function InventoryPlants({ plants }: { plants: InventoryData["plants"] }): ReactNode {
	if (!plants) {
		return <>
			<SectionHeader first>{i18n.t("app:inventory.views.plants")}</SectionHeader>
			<ExpandableList><EmptyState>{i18n.t("app:inventory.noPlants")}</EmptyState></ExpandableList>
		</>;
	}
	return <>
		<InventorySeed seed={plants.seed} />
		<InventoryCarriedPlants plants={plants} />
	</>;
}

const ARTIFACTS: {
	name: string; icon: string; owned: (artifacts: InventoryArtifacts) => boolean;
}[] = [
	{
		name: "expedition", icon: "expedition.talisman", owned: artifacts => artifacts.hasTalisman === true
	},
	{
		name: "clone", icon: "expedition.cloneTalisman", owned: artifacts => artifacts.hasCloneTalisman === true
	},
	{
		name: "harvest", icon: "city.gardenStatus.remoteHarvestTalisman", owned: artifacts => artifacts.hasRemoteHarvestTalisman === true
	},
	{
		name: "veil", icon: "expedition.veilTalisman", owned: artifacts => artifacts.hasVeilTalisman === true
	},
	{
		name: "telescope", icon: "other.telescope", owned: ownsTelescope
	}
];

/** Only what the player holds: a talisman still to be found is a surprise the inventory does not spoil. */
function InventoryArtifactList({ artifacts }: { artifacts: InventoryArtifacts }): ReactNode {
	const observation = useSkyObservation();
	const held = ARTIFACTS.filter(artifact => artifact.owned(artifacts));
	if (held.length === 0) {
		return null;
	}
	return <>
		<SectionHeader>{i18n.t("app:inventory.artifacts.title")}</SectionHeader>
		<ExpandableList>{held.map(artifact => <EntryRow
			key={artifact.name}
			emblem={<TwemojiIcon emoji={AppIcons.getIcon(artifact.icon)} size={Theme.dimensions.headerIcon} />}
			title={i18n.t(`app:inventory.artifacts.${artifact.name}`)}
		/>)}</ExpandableList>
		{ownsTelescope(artifacts)
			? <ActionStack><ActionBanner icon={Telescope} label={i18n.t("commands:inventory.observeSky")} onPress={observation.observe} /></ActionStack>
			: null}
		<SkyObservationSheet observation={observation} />
	</>;
}

function InventoryContent({
	view, data, artifacts, rows
}: {
	view: InventoryView; data: InventoryData; artifacts?: InventoryArtifacts; rows: ItemRows;
}): ReactNode {
	switch (view) {
		case "equipped": return <><InventoryEquipment data={data} rows={rows} /><RemedyPocket data={data} rows={rows} />{artifacts ? <InventoryArtifactList artifacts={artifacts} /> : null}</>;
		case "reserve": return <InventoryReserve data={data} rows={rows} />;
		case "materials": return <InventoryMaterials materials={data.materials} />;
		default: return <InventoryPlants plants={data.plants} />;
	}
}

/** The daily bonus is the one action with a delay, so the screen says how long it still has to run. */
function dailyBonusLock(availableAt: number | undefined, now: number): Lock | undefined {
	const remaining = availableAt === undefined ? 0 : availableAt - now;
	if (remaining <= 0) {
		return undefined;
	}
	return {
		reason: i18n.t("app:dailyBonus.locked", { time: formatDurationMinutes(remaining / MILLISECONDS_PER_MINUTE) }),
		icon: Clock3
	};
}

/** Draws an item row, which knows from the whole inventory what the item allows. */
type ItemRows = {
	render: (entry: InventoryItem, category: InventoryCategory) => ReactNode;
	renderPocket: (remedy: SupportItem) => ReactNode;
};

function useItemRows(data: InventoryData, dailyBonusAvailableAt: number | undefined, actions: InventoryItemActions, dailyBonusToClaim: number): ItemRows {
	const unfolding = useExpandedEntry<string>();
	const dailyLock = dailyBonusLock(dailyBonusAvailableAt, useCurrentTime(CLAIMABLES_TICK_MS));
	const equippedObjectGivesDaily = givesDailyBonus(data.object);
	return {
		render: (entry, category): ReactNode => {
			if (entry.item.id === 0) {
				return <InventoryItemRow item={entry.item} />;
			}
			const capacity = reserveCapacity(data, category);
			const reserveFull = data[category.reserve].length >= capacity;
			const choices = itemActions(entry, {
				reserveFull, noReserve: capacity === 0, dailyLock, equippedObjectGivesDaily
			});
			return <InventoryItemCard
				entry={entry}
				choices={choices}
				actions={actions}
				unfolding={unfolding}
				badge={choices.some(choice => choice.action === ITEM_ACTIONS.DAILY && !choice.lock) ? dailyBonusToClaim : 0}
			/>;
		},

		// The pocket belongs to no category: its remedy can only be taken from there.
		renderPocket: (remedy): ReactNode => <InventoryItemCard
			entry={{
				item: remedy, kind: "potion", slot: REMEDY_POCKET_SLOT, equipped: false
			}}
			choices={[{ action: ITEM_ACTIONS.DRINK }]}
			actions={actions}
			unfolding={unfolding}
		/>
	};
}

function InventoryScreen({
	data, artifacts, dailyBonusAvailableAt, dailyBonusToClaim
}: {
	data: InventoryData;
	artifacts: InventoryArtifacts | undefined;
	dailyBonusAvailableAt: number | undefined;
	dailyBonusToClaim: number;
}): ReactNode {
	const [view, setView] = useState<InventoryView>("equipped");
	const actions = useInventoryItemActions();
	const rows = useItemRows(data, dailyBonusAvailableAt, actions, dailyBonusToClaim);
	const dailyBonusView: InventoryView = givesDailyBonus(data.object) ? "equipped" : "reserve";
	return <>
		<SegmentedControl options={INVENTORY_VIEWS.map(value => ({
			value,
			label: i18n.t(`app:inventory.views.${value}`),
			...value === dailyBonusView && dailyBonusToClaim > 0 ? { badge: dailyBonusToClaim } : {},
			...AppIcons.getIconOrNull(VIEW_ICONS[value]) === null ? {} : { icon: AppIcons.getIcon(VIEW_ICONS[value]) }
		}))} value={view} onChange={setView} label={i18n.t("app:profile.titles.inventory")} />
		<InventoryContent view={view} data={data} artifacts={artifacts} rows={rows} />
	</>;
}

export function Inventory({
	inventoryData, artifacts, dailyBonusAvailableAt, dailyBonusToClaim = 0
}: {
	inventoryData: InventoryData | null;
	artifacts?: InventoryArtifacts;
	dailyBonusAvailableAt?: number;
	dailyBonusToClaim?: number;
}): ReactNode {
	if (!inventoryData) {
		return <Note>{i18n.t("app:common.loading")}</Note>;
	}
	return <InventoryScreen data={inventoryData} artifacts={artifacts} dailyBonusAvailableAt={dailyBonusAvailableAt} dailyBonusToClaim={dailyBonusToClaim} />;
}
