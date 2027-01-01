import {
	ReactNode, useState
} from "react";
import { View } from "react-native";
import {
	CITY_DATA_KINDS, CITY_REACTION_KINDS
} from "ws-packets/src/fromServer/collectors";
import type { CityMenuData } from "@/src/collectors/CityCollector";
import { isChoosable } from "@/src/collectors/CollectorLabels";
import { PageFade } from "@/src/design/PageFade";
import { CONTENT_WIDTH } from "@/src/design/Layout";
import { Note } from "@/src/design/Primitives";
import { ActionBanner } from "@/src/design/Sections";
import {
	TAB_BAR_FADE_RISE, TabBarSpaceProvider, useTabBarSpace
} from "@/src/design/TabBarSpace";
import { Theme } from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";
import { useLargeText } from "@/src/design/useLargeText";
import { i18n } from "@/src/translations/i18n";

const FADE = {
	rise: 28, solidFrom: 0.35
} as const;

/** Room the button took last time, a banner of one line until then: a page resumed down to its end is not cut short while it is measured. */
let measuredHeight = 52 + TAB_BAR_FADE_RISE;

const useStyles = createStyles(() => ({
	page: { flex: 1 },
	footer: {
		position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: Theme.spacing.xl
	},

	/** As wide as the page above it, which does not fill a wide screen. */
	action: {
		width: "100%", maxWidth: CONTENT_WIDTH - Theme.spacing.xl * 2, alignSelf: "center", paddingBottom: TAB_BAR_FADE_RISE
	}
}));

/** Leaving pays the stay: the points already guaranteed are said on the way out. */
function stayScore(data: CityMenuData["data"]): string | undefined {
	const score = data.type === CITY_DATA_KINDS.CITY ? data.data.snapshot?.minimumCityStayScore : undefined;
	return score ? i18n.t("app:city.subtitles.exitStayScore", { count: score }) : undefined;
}

type WayOutProps = {
	collector: CityMenuData; pending: boolean; onChoose: (index: number) => void;
};

function exitIndexOf(collector: CityMenuData): number {
	return collector.reactions.findIndex(reaction => reaction.type === CITY_REACTION_KINDS.EXIT);
}

function WayOutButton({
	collector, pending, onChoose, detail
}: WayOutProps & { detail?: string | undefined }): ReactNode {
	const exitIndex = exitIndexOf(collector);
	return <ActionBanner
		quiet
		label={i18n.t("app:city.resumeRoad")}
		{...detail ? { detail } : {}}
		pending={pending}
		disabled={!isChoosable(collector.reactions[exitIndex], collector.data)}
		onPress={(): void => onChoose(exitIndex)}
	/>;
}

/** In a very large text, a button always in sight would hide the page: it waits at its end, with the points of the stay. */
export function WayOutAtTheEnd(props: WayOutProps): ReactNode {
	const largeText = useLargeText();
	const score = stayScore(props.collector.data);
	if (!largeText || exitIndexOf(props.collector) < 0) {
		return null;
	}
	return <>
		{score ? <Note>{score}</Note> : null}
		<WayOutButton {...props} />
	</>;
}

/**
 * The page of the city, with the way out in sight above the tab bar. It stays quiet: the services are what the page
 * is for, and a player coming from Discord took a dark button for the report that opens the city.
 */
export function CityWithWayOut({
	collector, pending, onChoose, children
}: WayOutProps & { children: ReactNode }): ReactNode {
	const styles = useStyles();
	const tabBarSpace = useTabBarSpace();
	const [height, setHeight] = useState(measuredHeight);
	const largeText = useLargeText();
	if (largeText || exitIndexOf(collector) < 0) {
		return children;
	}
	return <View style={styles.page}>
		<TabBarSpaceProvider space={tabBarSpace + height}>{children}</TabBarSpaceProvider>
		<View pointerEvents="box-none" style={[styles.footer, { paddingBottom: tabBarSpace }]}>
			<PageFade {...FADE} />
			<View style={styles.action} onLayout={(event): void => {
				measuredHeight = event.nativeEvent.layout.height;
				setHeight(measuredHeight);
			}}>
				<WayOutButton collector={collector} pending={pending} onChoose={onChoose} detail={stayScore(collector.data)} />
			</View>
		</View>
	</View>;
}
