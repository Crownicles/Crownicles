import {
	Fragment, ReactNode
} from "react";
import {
	StyleSheet, Text, View
} from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { makeFromClientPacket } from "ws-packets/src/MakePackets";
import { GardenInfoReq } from "ws-packets/src/fromClient/GardenReq";
import { GardenRes } from "ws-packets/src/fromServer/home/GardenRes";
import {
	GardenSnapshot, GardenCompostOffer, GardenOperation, GardenOutcome, GARDEN_OPERATIONS, GARDEN_ACCESS
} from "ws-packets/src/objects/Garden";
import { GameClient } from "@/src/networking/GameClient";
import {
	GAME_ENTITIES, gameKey
} from "@/src/store/GameEntities";
import { useGameQuery } from "@/src/store/useGameQuery";
import { useGardenActions } from "@/src/store/useGardenActions";
import { GameQueryContent } from "@/src/components/GameQueryContent";
import {
	Button, ButtonRow, Note, SectionHeader
} from "@/src/design/Primitives";
import {
	ActionBanner, ActionStack, EFFECT_TONES, Effects, EntryRow, ExpandableEntry, ExpandableList, Fact, Figures, Gauge, Lock, useSectionStyles
} from "@/src/design/Sections";
import {
	Check, Clock3, Droplets, Sprout
} from "@/src/design/FightIcons";
import {
	ExpandedEntry, useExpandedEntry
} from "@/src/design/useExpandedEntry";
import { plantName } from "@/src/display/Resources";
import { formatTimeUntil } from "@/src/display/ItemEffects";
import {
	plotGrowth, withRipenedPlots
} from "@/src/display/GardenGrowth";
import { AppIcons } from "@/src/AppIcons";
import { i18n } from "@/src/translations/i18n";
import {
	SURFACES, useSurface
} from "@/src/design/Surface";
import { Theme } from "@/src/design/Theme";
import { useColors } from "@/src/design/ThemeContext";
import {
	CLOCK_INTERVALS, useCurrentTime
} from "@/src/store/useCurrentTime";

/** Among the rows of a card, as far from its edge as their texts. */
const styles = StyleSheet.create({ inCard: {
	paddingHorizontal: Theme.spacing.lg, paddingBottom: Theme.spacing.md
} });

type GardenActions = {
	pending: boolean;
	unfolding: ExpandedEntry<string>;
	submit: (operation: GardenOperation) => Promise<void>;
};
type GardenPlot = GardenSnapshot["plots"][number];

/** An operation is confirmed inside the row it belongs to, so the player never loses sight of it. */
function GardenChoice({
	entryKey, label, caption, end, operation, actions, action, children
}: {
	entryKey: string;
	label: string;
	caption?: string;
	end?: string;
	operation: GardenOperation;
	actions: GardenActions;
	action: string;

	/** What to know before confirming. */
	children?: ReactNode;
}): ReactNode {
	const sectionStyles = useSectionStyles();
	return <ExpandableEntry
		label={label}
		{...caption ? { caption } : {}}
		{...end ? { end: <Text style={sectionStyles.caption}>{end}</Text> } : {}}
		dimmed={actions.pending}
		expanded={actions.unfolding.isExpanded(entryKey)}
		onToggle={(): void => actions.unfolding.toggle(entryKey)}
	>
		{children}
		<ActionBanner
			icon={Check}
			label={action}
			pending={actions.pending}
			onPress={(): void => {
				actions.unfolding.collapse();
				actions.submit(operation).catch(console.error);
			}}
		/>
	</ExpandableEntry>;
}

function GardenPlotRow({
	plot, garden, actions, now
}: {
	plot: GardenPlot; garden: GardenSnapshot; actions: GardenActions; now: number;
}): ReactNode {
	const colors = useColors();
	if (plot.plantId !== 0) {
		return <Gauge
			label={i18n.t("app:city.garden.plotPlant", {
				slot: plot.slot + 1, plant: plantName(plot.plantId)
			})}
			value={plotGrowth(plot, now)}
			ratio={plot.growthProgress}
			color={colors.green}
		/>;
	}
	if (!garden.eligibility.canPlantSeed) {
		return <EntryRow
			title={i18n.t("app:city.garden.plot", { slot: plot.slot + 1 })}
			subtitle={i18n.t(garden.accessMode === GARDEN_ACCESS.FULL ? "app:city.garden.empty" : "app:city.garden.free")}
		/>;
	}
	return <GardenChoice
		entryKey={`plot-${plot.slot}`}
		label={i18n.t("app:city.garden.plot", { slot: plot.slot + 1 })}
		caption={i18n.t("app:city.garden.empty")}
		operation={{
			type: GARDEN_OPERATIONS.PLANT, gardenSlot: plot.slot
		}}
		actions={actions}
		action={`${i18n.t("app:garden.plant")} · ${plantName(garden.seedPlantId)}`}
	/>;
}

function ReceivedMaterials({ materials }: { materials: number[] }): ReactNode {
	const inCard = useSurface() === SURFACES.CARD;
	const counts = new Map<number, number>();
	for (const materialId of materials) {
		counts.set(materialId, (counts.get(materialId) ?? 0) + 1);
	}
	return <View style={inCard && styles.inCard}><Effects items={[...counts].map(([materialId, quantity]) => ({
		label: i18n.t(`models:materials.${materialId}`),
		value: i18n.t("app:garden.quantity", { count: quantity }),
		tone: EFFECT_TONES.GAIN,
		emoji: AppIcons.getIconOrNull(`materials.${materialId}`) ?? AppIcons.getIcon("inventory.stock")
	}))} /></View>;
}

function GardenResult({ outcome }: { outcome: GardenOutcome | null }): ReactNode {
	if (!outcome) {
		return null;
	}
	switch (outcome.kind) {
		case "plant": return <Note>{i18n.t("app:garden.planted", {
			plant: plantName(outcome.plantId), slot: outcome.gardenSlot + 1
		})}</Note>;
		case "water": return <Note>{i18n.t("app:garden.watered", {
			count: outcome.slotsWatered, ready: outcome.slotsBecameReady
		})}</Note>;
		case "harvest": return <><Note>{i18n.t("app:garden.harvested", {
			stored: outcome.plantsHarvested, composted: outcome.plantsComposted
		})}</Note><ReceivedMaterials materials={outcome.compostResults.map(result => result.materialId)} /></>;
		case "compost": return <><Note>{i18n.t("app:garden.composted", { count: outcome.quantity })}</Note><ReceivedMaterials materials={outcome.materials} /></>;
		case "notEnoughPlants": return <Note>{i18n.t("app:garden.notEnoughPlants")}</Note>;
		case "noAccess": return <Note>{i18n.t(`app:garden.noAccess.${outcome.reason}`)}</Note>;
		case "error": return <Note>{i18n.t(`app:garden.errors.${outcome.error}`)}</Note>;
		default: return null;
	}
}

function materialLabel(materialId: number): string {
	return `${AppIcons.getIconOrNull(`materials.${materialId}`) ?? ""} ${i18n.t(`models:materials.${materialId}`)}`.trim();
}

function isAnswerTo(offer: GardenCompostOffer, answer: GardenOutcome | null): boolean {
	return answer?.kind === "compost" && answer.plantId === offer.plantId && answer.quantity === offer.quantity;
}

/** What came out of a compost is told under the very row it was asked from, or first when that row left with the last plants. */
function CompostOffers({
	offers, actions, answer
}: {
	offers: GardenCompostOffer[]; actions: GardenActions; answer: GardenOutcome | null;
}): ReactNode {
	if (!offers.length) {
		return <GardenResult outcome={answer} />;
	}
	const answered = offers.find(offer => isAnswerTo(offer, answer));
	return <>
		<SectionHeader>{i18n.t("app:garden.compost")}</SectionHeader>
		{answered ? null : <GardenResult outcome={answer} />}
		<ExpandableList>{offers.map(offer => <Fragment key={`${offer.plantId}-${offer.quantity}`}>
			<GardenChoice
				entryKey={`compost-${offer.plantId}-${offer.quantity}`}
				label={plantName(offer.plantId)}
				caption={i18n.t("app:garden.confirmCompost", {
					plant: plantName(offer.plantId), count: offer.quantity
				})}
				end={i18n.t("app:garden.quantity", { count: offer.quantity })}
				operation={{
					type: GARDEN_OPERATIONS.COMPOST, plantId: offer.plantId, quantity: offer.quantity
				}}
				actions={actions}
				action={i18n.t("app:garden.compost")}
			>
				{offer.materials?.length ? <Note>{i18n.t("app:garden.compostMaterials", { materials: offer.materials.map(materialLabel).join(", ") })}</Note> : null}
			</GardenChoice>
			{offer === answered ? <GardenResult outcome={answer} /> : null}
		</Fragment>)}</ExpandableList>
	</>;
}

/** Harvesting and watering are pressed below the plots, composting row by row: each answer shows where the player is looking. */
const ANSWERED_BY_THE_BUTTONS = new Set<GardenOutcome["kind"]>(["harvest", "water"]);
const ANSWERED_BY_THE_COMPOST = new Set<GardenOutcome["kind"]>(["compost", "notEnoughPlants"]);

type GardenAnswers = {
	top: GardenOutcome | null; buttons: GardenOutcome | null; compost: GardenOutcome | null;
};

function answersByPlace(outcome: GardenOutcome | null): GardenAnswers {
	const buttons = outcome !== null && ANSWERED_BY_THE_BUTTONS.has(outcome.kind);
	const compost = outcome !== null && ANSWERED_BY_THE_COMPOST.has(outcome.kind);
	return {
		top: buttons || compost ? null : outcome, buttons: buttons ? outcome : null, compost: compost ? outcome : null
	};
}

/** Watering waits for its cooldown, or for a plant that needs it. */
function waterLock(garden: GardenSnapshot, now: number): Lock | undefined {
	if (garden.eligibility.canWaterGarden) {
		return undefined;
	}
	return garden.wateringAvailableAt !== null && garden.wateringAvailableAt > now
		? {
			reason: i18n.t("app:garden.locks.watering", { time: formatTimeUntil(garden.wateringAvailableAt, now) }), icon: Clock3
		}
		: { reason: i18n.t("app:garden.errors.noPlantsToWater") };
}

/** How many ripe plants the storage has no room left for: Core composts them on the spot. */
export function harvestOverflow({
	plots, plantStorage
}: Pick<GardenSnapshot, "plots" | "plantStorage">): number {
	const ripe = plots.filter(plot => plot.isReady).map(plot => plot.plantId);
	return plantStorage.reduce((overflow, stored) => {
		const harvested = ripe.filter(plantId => plantId === stored.plantId).length;
		return overflow + Math.min(harvested, Math.max(0, stored.quantity + harvested - stored.maxCapacity));
	}, 0);
}

/** What the garden holds at a glance: how much is ripe, and whether a seed waits to be planted. */
function GardenFigures({ garden }: { garden: GardenSnapshot }): ReactNode {
	const ready = garden.plots.filter(plot => plot.isReady).length;
	return <Figures items={[
		{
			caption: i18n.t("app:garden.ready"), value: `${ready} / ${garden.totalPlots}`
		},
		{
			caption: i18n.t("app:inventory.seed"), value: garden.hasSeed ? plantName(garden.seedPlantId) : i18n.t("app:garden.noSeed")
		}
	]} />;
}

function GardenPlots({
	garden: described, actions, answer
}: {
	garden: GardenSnapshot; actions: GardenActions; answer: GardenOutcome | null;
}): ReactNode {
	const lockFor = (lock: Lock | undefined): { lock?: Lock } => lock ? { lock } : {};
	const now = useCurrentTime(CLOCK_INTERVALS.MINUTE_MS);
	const garden = withRipenedPlots(described, now);
	const overflow = harvestOverflow(garden);
	const lacksSeed = garden.accessMode === GARDEN_ACCESS.FULL && !garden.hasSeed && garden.plots.some(plot => plot.plantId === 0);
	return <>
		<GardenFigures garden={garden} />
		<SectionHeader>{i18n.t("app:garden.plots")}</SectionHeader>
		{lacksSeed ? <Note>{i18n.t("app:city.garden.needsSeed")}</Note> : null}
		<ExpandableList>{garden.plots.map(plot => <GardenPlotRow key={plot.slot} plot={plot} garden={garden} actions={actions} now={now} />)}</ExpandableList>
		{garden.accessMode === GARDEN_ACCESS.VIEW_ONLY
			? null
			: <ActionStack>
				<ActionBanner
					icon={Sprout}
					label={i18n.t("app:garden.harvest")}
					pending={actions.pending}
					{...lockFor(garden.eligibility.canHarvest ? undefined : { reason: i18n.t("app:garden.errors.noReadyPlants") })}
					{...overflow > 0 ? { hint: { reason: i18n.t("app:garden.overflow", { count: overflow }) } } : {}}
					onPress={(): void => {
						actions.submit({ type: GARDEN_OPERATIONS.HARVEST }).catch(console.error);
					}}
				/>
				{garden.accessMode === GARDEN_ACCESS.FULL
					? <ActionBanner
						icon={Droplets}
						label={i18n.t("app:garden.water")}
						pending={actions.pending}
						{...lockFor(waterLock(garden, now))}
						onPress={(): void => {
							actions.submit({ type: GARDEN_OPERATIONS.WATER }).catch(console.error);
						}}
					/>
					: null}
			</ActionStack>}
		<GardenResult outcome={answer} />
	</>;
}

function GardenStorage({ plants }: { plants: GardenSnapshot["plantStorage"] }): ReactNode {
	return <>
		<SectionHeader>{i18n.t("app:garden.storage")}</SectionHeader>
		<ExpandableList>{plants.map(plant => <Fact key={plant.plantId} label={plantName(plant.plantId)} value={i18n.t("app:profile.formats.progress", {
			value: plant.quantity, max: plant.maxCapacity
		})} />)}{!plants.length ? <Note>{i18n.t("app:homeChest.noStoredPlants")}</Note> : null}</ExpandableList>
	</>;
}

function GardenContent({
	garden, offers
}: {
	garden: GardenSnapshot; offers: GardenCompostOffer[];
}): ReactNode {
	const {
		pending, message, submit, outcome
	} = useGardenActions();
	const unfolding = useExpandedEntry<string>();
	const actions = {
		pending, unfolding, submit
	};
	const answers = answersByPlace(outcome);
	return <>
		{garden.accessMode === GARDEN_ACCESS.READ_ONLY ? <Note>{i18n.t("app:garden.remote")}</Note> : null}
		{garden.accessMode === GARDEN_ACCESS.VIEW_ONLY ? <Note>{i18n.t("commands:garden.viewOnly")}</Note> : null}
		{message ? <Note>{message}</Note> : null}
		<GardenResult outcome={answers.top} />
		<GardenPlots garden={garden} actions={actions} answer={answers.buttons} />
		<GardenStorage plants={garden.plantStorage} />
		<CompostOffers offers={offers} actions={actions} answer={answers.compost} />
	</>;
}

export function HomeGarden(): ReactNode {
	const queryClient = useQueryClient();
	const state = useGameQuery(GAME_ENTITIES.GARDEN, () => GameClient.request(makeFromClientPacket(GardenInfoReq, {}), GardenRes));
	return <>
		<GameQueryContent state={state} entity={GAME_ENTITIES.GARDEN}>{packet => packet.outcome.kind === "snapshot" ? <GardenContent garden={packet.outcome.garden} offers={packet.outcome.compostOffers} /> : <GardenResult outcome={packet.outcome} />}</GameQueryContent>
		<ButtonRow><Button onPress={(): void => { queryClient.invalidateQueries({ queryKey: gameKey(GAME_ENTITIES.GARDEN) }).catch(console.error); }}>{i18n.t("app:garden.refresh")}</Button></ButtonRow>
	</>;
}
