import { CoveredPage } from "@/src/design/CoveredPage";
import {
	ReactNode, useState
} from "react";
import { useRouter } from "expo-router";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	CITY_DATA_KINDS,
	CITY_REACTION_KINDS,
	GENERIC_REACTION_KINDS,
	CityMobileSnapshot,
	ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import { AppIcons } from "@/src/AppIcons";
import { CitySubmenuView } from "@/src/collectors/CitySubmenuView";
import { needsCare } from "@/src/collectors/CityCare";
import {
	cityRowEnd as renderCityRowEnd,
	cityRowSubtitle as renderCityRowSubtitle
} from "@/src/collectors/CityRowDetails";
import {
	cityReactionAvailable, cityRowIcon, cityRowTitle, iconForPath
} from "@/src/collectors/CityRowPresentation";
import { groupCityEntries } from "@/src/collectors/CityMenuModel";
import { CitySection } from "@/src/collectors/CityRows";
import { CityTools } from "@/src/components/CityTools";
import {
	CityWithWayOut, WayOutAtTheEnd
} from "@/src/collectors/CityWayOut";
import { promisedHome } from "@/src/store/PromisedHome";
import { announcedUpgrade } from "@/src/store/AnnouncedUpgrade";
import {
	isUpgradeReaction, upgradeForReaction
} from "@/src/collectors/CityUpgrades";
import {
	Note, Screen
} from "@/src/design/Primitives";
import {
	Lock, Standing
} from "@/src/design/Sections";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { SplitView } from "@/src/design/SplitView";
import { useLayout } from "@/src/design/Layout";
import { HomeServicePage } from "@/src/components/HomeServicePage";
import { KingdomMapPage } from "@/src/components/WorldMap";
import {
	ScrollPlace, useKeptScroll
} from "@/src/store/useKeptScroll";
import { i18n } from "@/src/translations/i18n";
import {
	HOME_SERVICE_DESTINATIONS, homeServiceHref
} from "@/src/navigation/HomeServices";

type CityCollectorProps = {
	collector: ReactionCollectorCreation;
	onChoose: (reactionIndex: number) => void;
	submitting: boolean;
};

export type CityMenuData = Pick<ReactionCollectorCreation, "data" | "reactions">;
type CityMenuProps = Omit<CityCollectorProps, "collector"> & { collector: CityMenuData };

type CityCollectorData = Extract<ReactionCollectorCreation["data"], { type: typeof CITY_DATA_KINDS.CITY }>;

export type CityEntry = {
	reaction: ReactionCollectorReaction; index: number;
};
export type CitySubmenu = "home" | "homeBed" | "homeChest" | "homeGarden" | "homeCooking" | "homeUpgrade" | "notary" | "inn" | "enchanter" | "blacksmith" | "scrapDealer" | "royalBlacksmith" | "guild" | "guildFoodShop" | "care" | "bossArchivist";

export type CityNavigationItem = {
	kind: "navigation";
	key: string;
	view: CitySubmenu;
	innId?: string;
	iconPath: string;
	title: string;
	subtitle?: string;

	/** Until when what waits behind the row is on hold: the row still opens, and says how long is left. */
	restsUntil?: number;
};

export type CityInfoItem = {
	kind: "info";
	key: string;
	iconPath: string;
	title: string;
	subtitle: string;

	/** An action the player cannot take yet, written in grey with the reason on the row. */
	lock?: Lock;

	/** What the row tells once touched, when the reason deserves more than a line. */
	details?: ReactNode;
};

export type CityReactionItem = {
	kind: "reaction"; entry: CityEntry;
};
export type CityListItem = CityNavigationItem | CityInfoItem | CityReactionItem;
export type CityGroup = "housing" | "services" | "shops" | "guild";
export type CityMenuModel = {
	groups: Record<CityGroup, CityListItem[]>; submenus: Record<CitySubmenu, CityEntry[]>;
};
export type CityGroupingOptions = {
	availableServices?: string[];
	innIds?: string[];
	homeOwned?: NonNullable<CityMobileSnapshot["home"]>["owned"];
	homeManage?: NonNullable<CityMobileSnapshot["home"]>["manage"];
	homeElsewhere?: NonNullable<CityMobileSnapshot["home"]>["elsewhere"];

	/** Whether this city sells an apartment the player could buy, which would open the home here. */
	apartmentForSale?: boolean;

	/** The rent the notary can hand over now, across every apartment the player owns. */
	rentToClaim?: number;
	shops?: CityMobileSnapshot["shops"];
	guildFoodShop?: CityMobileSnapshot["guildFoodShop"];

	/** What the city can treat, when the player needs care. */
	care?: Pick<CityMobileSnapshot, "affectionSheet" | "health">;

	/** What the player owes at the notary, which opens to them even with nothing to sell. */
	notaryDebt?: CityMobileSnapshot["notaryDebt"];
};
export type CityGroupingState = {
	groups: Record<CityGroup, CityListItem[]>;
	submenus: Record<CitySubmenu, CityEntry[]>;
	inns: Map<string, CityEntry[]>;
	hasNotary: boolean;
	hasGuildActions: boolean;
};
export type CitySubmenuSection = {
	title: string; items: CityListItem[];
};

const CITY_EMBLEM_SIZE = 34;

type CitySectionDefinition = {
	key: CityGroup; title: string; hint?: string;
};

/** A home or an apartment here is what the player comes back to; a debt freezes everything else, so the notary cannot wait either. */
function housingComesFirst(snapshot: CityMobileSnapshot | undefined): boolean {
	return Boolean(snapshot?.home?.owned ?? snapshot?.notaryDebt);
}

/** What anyone can use comes first, the housing of a player who has none here after it. */
function citySectionDefinitions(snapshot: CityMobileSnapshot | undefined): CitySectionDefinition[] {
	const housing: CitySectionDefinition = {
		key: "housing", title: i18n.t("app:city.titles.housing")
	};
	const first = housingComesFirst(snapshot);
	return [
		...first ? [housing] : [],
		{
			key: "services", title: i18n.t("app:city.titles.services")
		},
		{
			key: "shops", title: i18n.t("app:city.titles.shops")
		},
		...first ? [] : [housing],
		{
			key: "guild", title: i18n.t("app:city.titles.guild")
		}
	];
}

function cityOverview({
	collector, snapshot, model, locationName, locationDescription, mapIcon, choose, navigate, locked, submitting, scroll
}: {
	collector: CityMenuData;
	snapshot: CityMobileSnapshot | undefined;
	scroll: ScrollPlace;
	model: CityMenuModel;
	locationName: string;
	locationDescription: string;
	mapIcon: ReactNode | undefined;
	choose: (index: number) => void;
	navigate: (item: CityNavigationItem) => void;
	locked: boolean;
	submitting: boolean;
}): ReactNode {
	const sections = citySectionDefinitions(snapshot).filter(section => model.groups[section.key].length > 0);
	return <CityWithWayOut collector={collector} pending={submitting} onChoose={choose}><Screen scroll={scroll}>
		<Standing {...mapIcon ? { emblem: mapIcon } : {}} caption={i18n.t("app:city.titles.eyebrow")} title={locationName} subtitle={locationDescription} />
		<CityTools />
		{sections.map(section => <CitySection
			key={section.key}
			title={section.title}
			hint={section.hint}
			items={model.groups[section.key]}
			collector={collector}
			onChoose={choose}
			onNavigate={navigate}
			locked={locked}
			iconForPath={iconForPath}
			rowIcon={cityRowIcon}
			rowTitle={cityRowTitle}
			rowSubtitle={renderCityRowSubtitle}
			rowEnd={renderCityRowEnd}
			reactionAvailable={cityReactionAvailable}
		/>)}
		<WayOutAtTheEnd collector={collector} pending={submitting} onChoose={choose} />
		{submitting ? <Note>{i18n.t("app:collector.answering")}</Note> : null}
	</Screen></CityWithWayOut>;
}

function cityServiceOptions(data: CityCollectorData): Pick<CityGroupingOptions, "availableServices" | "innIds" | "shops" | "guildFoodShop"> {
	const snapshot = data.data.snapshot;
	return {
		availableServices: data.data.availableServices,
		innIds: snapshot?.inns?.map(inn => inn.innId),
		shops: snapshot?.shops,
		guildFoodShop: snapshot?.guildFoodShop
	};
}

function rentToClaim(notary: CityMobileSnapshot["apartmentNotary"]): number | undefined {
	return notary?.ownedApartments.filter(apartment => apartment.canClaim).reduce((total, apartment) => total + apartment.accumulatedRent, 0);
}

function cityHomeOptions(snapshot: CityMobileSnapshot | undefined): Pick<CityGroupingOptions, "homeOwned" | "homeManage" | "homeElsewhere" | "apartmentForSale" | "rentToClaim"> {
	const home = snapshot?.home;
	const notary = snapshot?.apartmentNotary;
	return {
		homeOwned: home?.owned,
		homeManage: home?.manage,
		homeElsewhere: home?.elsewhere,
		apartmentForSale: notary?.forSale !== undefined,
		rentToClaim: rentToClaim(notary)
	};
}

function cityGroupingOptions(data: CityCollectorData): Parameters<typeof groupCityEntries>[1] {
	const { snapshot } = data.data;
	return {
		...cityServiceOptions(data),
		...cityHomeOptions(snapshot),
		...needsCare(snapshot) && snapshot ? { care: snapshot } : {},
		...snapshot?.notaryDebt ? { notaryDebt: snapshot.notaryDebt } : {}
	};
}

function renderGardenView({
	collector, model, snapshot, choose, gardenCloseIndex, locked
}: {
	collector: CityMenuData;
	model: CityMenuModel;
	snapshot: CityMobileSnapshot | undefined;
	choose: (index: number) => void;
	gardenCloseIndex: number;
	locked: boolean;
}): ReactNode {
	return <CitySubmenuView
		view="homeGarden"
		entries={model.submenus.homeGarden}
		collector={collector}
		snapshot={snapshot}
		onChoose={choose}
		onNavigate={() => undefined}
		onBack={() => {
			if (gardenCloseIndex >= 0) {
				choose(gardenCloseIndex);
			}
		}}
		backLabel={i18n.t("app:city.actions.close")}
		locked={locked}
	/>;
}

function renderSubmenuView({
	submenu, innId, model, collector, snapshot, choose, navigate, back, locked
}: {
	submenu: CitySubmenu;
	innId: string | undefined;
	model: CityMenuModel;
	collector: CityMenuData;
	snapshot: CityMobileSnapshot | undefined;
	choose: (index: number) => void;
	navigate: (item: CityNavigationItem) => void;
	back: () => void;
	locked: boolean;
}): ReactNode {
	const submenuEntries = submenu === "inn" && innId
		? model.submenus.inn.filter(entry => (entry.reaction.data as { innId: string }).innId === innId)
		: model.submenus[submenu];

	if (submenu in HOME_SERVICE_DESTINATIONS) {
		return <HomeServicePage
			overlay
			service={HOME_SERVICE_DESTINATIONS[submenu as keyof typeof HOME_SERVICE_DESTINATIONS]}
			onClose={back}
		/>;
	}
	return <CitySubmenuView
		overlay
		view={submenu}
		innId={innId}
		entries={submenuEntries}
		collector={collector}
		snapshot={snapshot}
		onChoose={choose}
		onNavigate={navigate}
		onBack={back}
		locked={locked}
	/>;
}

function cityCollectorView({
	collector, model, snapshot, gardenOnly, gardenCloseIndex, steps, choose, navigate, enter, leave, deep, tool, locked, locationName, locationDescription, mapIcon, submitting, scroll
}: {
	collector: CityMenuData;
	scroll: ScrollPlace;
	model: CityMenuModel;
	snapshot: CityMobileSnapshot | undefined;
	gardenOnly: boolean;
	gardenCloseIndex: number;
	steps: SubmenuStep[];
	choose: (index: number) => void;
	navigate: (item: CityNavigationItem) => void;

	/** From the list of the city, a place takes the one shown beside it. */
	enter: (item: CityNavigationItem) => void;
	leave: (key: string) => void;

	/** The page shown was opened from another one. */
	deep: boolean;

	/** A tool of the adventure asked for over the city. */
	tool: ReactNode;
	locked: boolean;
	locationName: string;
	locationDescription: string;
	mapIcon: ReactNode | undefined;
	submitting: boolean;
}): ReactNode {
	if (gardenOnly) {
		return renderGardenView({
			collector, model, snapshot, choose, gardenCloseIndex, locked
		});
	}

	/** The city list keeps its place in the tree so an opening submenu never remounts it. */
	return <SplitView
		main={cityOverview({
			collector, snapshot, model, locationName, locationDescription, mapIcon, choose, navigate: enter, locked, submitting, scroll
		})}
		detail={tool ?? (steps.length > 0
			? steps.map(({
				view, innId, key
			}, index) => <CoveredPage key={key} over covered={index < steps.length - 1}>
				{renderSubmenuView({
					submenu: view, innId, model, collector, snapshot, choose, navigate, back: (): void => leave(key), locked
				})}
			</CoveredPage>)
			: null)}
		placeholder={<KingdomMapPage unnamed />}
		nested={!tool && deep}
	/>;
}

type SubmenuStep = {
	view: CitySubmenu;
	innId: string | undefined;

	/** Given when it opens: a page that stays keeps it, even when one under it goes away. */
	key: string;
};

type CityNavigation = {
	submenu: CitySubmenu | null;

	/** Closes that very page: another one may have opened over it while it was sliding away. */
	leave: (key: string) => void;
	innId: string | undefined;
	navigate: (item: CityNavigationItem) => void;
	enter: (item: CityNavigationItem) => void;
	deep: boolean;

	/** The pages to draw, each over the one it was opened from, which going back uncovers; side by side, only the last one shows. */
	steps: SubmenuStep[];
};

/** Submenus open on top of each other, so going back returns to the one they were opened from. */
export function useCityNavigation(careNeeded = true): CityNavigation {
	const router = useRouter();
	const [steps, setTrail] = useState<SubmenuStep[]>([]);

	// Healed meanwhile, the player has nothing left to do on the care page: it goes for good, not to come back with the next wound.
	const trail = careNeeded ? steps : steps.filter(step => step.view !== "care");
	if (trail.length < steps.length) {
		setTrail(trail);
	}
	const { panes } = useLayout();
	const openFrom = (under: SubmenuStep[]) => (item: CityNavigationItem): void => {
		// Side by side, a service of the home stays next to the city; on a phone, it is a page of its own.
		if (!panes && item.view in HOME_SERVICE_DESTINATIONS) {
			router.push(homeServiceHref(HOME_SERVICE_DESTINATIONS[item.view as keyof typeof HOME_SERVICE_DESTINATIONS]));
			return;
		}
		setTrail([
			...under, {
				view: item.view, innId: item.innId, key: `${under.length}-${item.view}`
			}
		]);
	};
	const current = trail.at(-1);
	return {
		submenu: current?.view ?? null,
		leave: (key): void => setTrail(opened => opened.filter(step => step.key !== key)),
		innId: current?.innId,
		navigate: openFrom(trail),
		enter: openFrom([]),
		deep: trail.length > 1,
		steps: panes ? trail.slice(-1) : trail
	};
}

/** What the page says an action brings is told again with its result, which comes without it. */
function rememberPromises(collector: CityMenuData, index: number): void {
	const reaction = collector.reactions[index];
	if (!reaction || collector.data.type !== CITY_DATA_KINDS.CITY) {
		return;
	}
	const { snapshot } = collector.data.data;
	if (reaction.type === CITY_REACTION_KINDS.APARTMENT_BUY) {
		promisedHome.remember(snapshot?.home?.elsewhere);
	}
	if (isUpgradeReaction(reaction)) {
		announcedUpgrade.remember(upgradeForReaction(reaction, snapshot)?.gain);
	}
}

export function CityMenu({
	collector, onChoose, submitting, tool = null, onLeaveTool
}: CityMenuProps & {
	tool?: ReactNode;

	/** Entering a place puts the tool shown beside the city away. */
	onLeaveTool?: () => void;
}): ReactNode {
	const {
		leave, navigate, enter, deep, steps
	} = useCityNavigation(collector.data.type !== CITY_DATA_KINDS.CITY || needsCare(collector.data.data.snapshot));
	const scroll = useKeptScroll(collector.data.type === CITY_DATA_KINDS.CITY ? collector.data.data.mapLocationId.toString() : "");
	const locked = submitting;
	const entries = collector.reactions.map((reaction, index) => ({
		reaction, index
	}));
	const choose = (index: number): void => {
		if (locked) {
			return;
		}

		// Everything but the way out brings the player back to this page.
		if (collector.reactions[index]?.type !== CITY_REACTION_KINDS.EXIT) {
			scroll.keep();
		}
		rememberPromises(collector, index);
		onChoose(index);
	};
	if (collector.data.type !== CITY_DATA_KINDS.CITY) {
		return null;
	}
	const data = collector.data;
	const snapshot = data.data.snapshot;
	const model = groupCityEntries(entries, cityGroupingOptions(data));
	const locationName = i18n.t(`models:map_locations.${data.data.mapLocationId}.name`);
	const locationDescription = i18n.t(`models:map_locations.${data.data.mapLocationId}.description`);
	const mapEmoji = AppIcons.getIconOrNull(`mapTypes.${data.data.mapTypeId}`);
	const mapIcon = mapEmoji ? <TwemojiIcon emoji={mapEmoji} size={CITY_EMBLEM_SIZE} /> : undefined;
	const gardenOnly = data.data.gardenOnly === true;
	const gardenCloseIndex = gardenOnly ? collector.reactions.findIndex(reaction => reaction.type === GENERIC_REACTION_KINDS.REFUSE) : -1;
	const enterPlace = (item: CityNavigationItem): void => {
		onLeaveTool?.();
		enter(item);
	};
	return cityCollectorView({
		collector,
		model,
		snapshot,
		gardenOnly,
		gardenCloseIndex,
		steps,
		choose,
		navigate,
		enter: enterPlace,
		leave,
		deep,
		tool,
		locked,
		locationName,
		locationDescription,
		mapIcon,
		submitting,
		scroll
	});
}

export function CityCollector({
	collector, onChoose, submitting
}: CityCollectorProps): ReactNode {
	const [answered, setAnswered] = useState(false);
	const choose = (index: number): void => {
		if (answered || submitting) {
			return;
		}
		setAnswered(true);
		onChoose(index);
	};
	return <CityMenu collector={collector} onChoose={choose} submitting={answered || submitting} />;
}
