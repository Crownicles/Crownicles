import { ReactNode } from "react";
import { CityMobileSnapshot } from "ws-packets/src/fromServer/collectors";
import {
	AffectionDetails, AffectionEmblem
} from "@/src/components/Affection";
import {
	Figures, Standing
} from "@/src/design/Sections";
import {
	affectionName, affectionTimeLeft
} from "@/src/display/Affections";
import { formatNumber } from "@/src/display/Amounts";
import {
	CLOCK_INTERVALS, useCurrentTime
} from "@/src/store/useCurrentTime";
import { i18n } from "@/src/translations/i18n";

/** What the player suffers from, before the ways the city has to treat it. */
export function CityCareSummary({ snapshot }: { snapshot: CityMobileSnapshot }): ReactNode {
	const currentTime = useCurrentTime(CLOCK_INTERVALS.MINUTE_MS);
	const {
		affectionSheet, health
	} = snapshot;
	return <>
		{health
			? <Figures items={[
				{
					caption: i18n.t("app:city.summary.health"), value: `${formatNumber(health.current)} / ${formatNumber(health.max)}`, unit: "health"
				}
			]} />
			: null}
		{affectionSheet
			? <>
				<Standing
					emblem={<AffectionEmblem affectionId={affectionSheet.affectionId} />}
					caption={i18n.t("app:affection.title")}
					title={affectionName(affectionSheet.affectionId)}
					subtitle={affectionTimeLeft(affectionSheet, currentTime)}
				/>
				<AffectionDetails sheet={affectionSheet} currentTime={currentTime} />
			</>
			: null}
	</>;
}
