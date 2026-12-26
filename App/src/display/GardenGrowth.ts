import { GardenSnapshot } from "ws-packets/src/objects/Garden";
import {
	formatLongDurationMinutes, MILLISECONDS_PER_MINUTE
} from "@/src/display/ItemEffects";
import { i18n } from "@/src/translations/i18n";

const MILLISECONDS_PER_SECOND = 1_000;

type Growth = Pick<GardenSnapshot["plots"][number], "isReady" | "readyAtTimestamp">;

/** Whether a plant is ripe, or for how long it still grows: the gauge next to it already shows its progress. */
export function plotGrowth(plot: Growth, now = Date.now()): string {
	return plot.isReady
		? i18n.t("app:city.garden.ready")
		: i18n.t("app:city.garden.readyIn", {
			time: formatLongDurationMinutes((plot.readyAtTimestamp * MILLISECONDS_PER_SECOND - now) / MILLISECONDS_PER_MINUTE)
		});
}

/** A plant that ripened since the server described the garden can be harvested without reloading the page. */
export function withRipenedPlots(garden: GardenSnapshot, now: number): GardenSnapshot {
	const ripened = (plot: GardenSnapshot["plots"][number]): boolean =>
		plot.plantId !== 0 && !plot.isReady && plot.readyAtTimestamp * MILLISECONDS_PER_SECOND <= now;
	if (!garden.plots.some(ripened)) {
		return garden;
	}
	return {
		...garden,
		plots: garden.plots.map(plot => ripened(plot)
			? {
				...plot, isReady: true, growthProgress: 1
			}
			: plot),
		eligibility: {
			...garden.eligibility, canHarvest: true
		}
	};
}
