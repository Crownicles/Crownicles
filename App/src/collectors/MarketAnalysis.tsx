import {
	ReactNode, useState
} from "react";
import {
	Text, View
} from "react-native";
import {
	MARKET_TRENDS, MarketTrendKind, ShopOutcome
} from "ws-packets/src/fromServer/shop/ShopRes";
import {
	ForecastLine, MarketForecast, marketReport
} from "@/src/display/ShopReport";
import {
	Note, SectionHeader
} from "@/src/design/Primitives";
import {
	ExpandableEntry, ExpandableList
} from "@/src/design/Sections";
import {
	ChevronDown, ChevronsDown, ChevronsUp, ChevronUp, LucideIcon, Minus
} from "@/src/design/FightIcons";
import { Story } from "@/src/design/Story";
import { Theme } from "@/src/design/Theme";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";
import { plainStory } from "@/src/display/Markdown";

const TREND_ICON_SIZE = 18;

const TREND_ICONS: Record<MarketTrendKind, LucideIcon> = {
	[MARKET_TRENDS.BIG_DROP]: ChevronsDown,
	[MARKET_TRENDS.DROP]: ChevronDown,
	[MARKET_TRENDS.STABLE]: Minus,
	[MARKET_TRENDS.NON_APPLICABLE]: Minus,
	[MARKET_TRENDS.RISE]: ChevronUp,
	[MARKET_TRENDS.BIG_RISE]: ChevronsUp
};

const useStyles = createStyles(colors => ({
	forecast: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.md, padding: Theme.spacing.lg
	},
	sheetForecast: { paddingHorizontal: 0 },
	trend: {
		width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.goldWash
	},
	words: {
		flex: 1, gap: Theme.spacing.xs
	},
	horizon: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.rowTitle, color: colors.ink
	},
	text: {
		fontFamily: Theme.fonts.regular, fontSize: Theme.fontSize.bodySmall, lineHeight: Theme.lineHeight.bodySmall, color: colors.muted
	},
	notice: { marginBottom: Theme.spacing.md },
	trends: {
		flexDirection: "row", gap: Theme.spacing.xs
	}
}));

function TrendIcon({ trend }: { trend: MarketTrendKind }): ReactNode {
	const colors = useColors();
	const Icon = TREND_ICONS[trend];
	return <Icon size={TREND_ICON_SIZE} color={colors.goldInk} />;
}

/** One moment to come: which way the price goes at a glance, then the advisor's words. */
function Forecast({
	line, inSheet = false
}: {
	line: ForecastLine; inSheet?: boolean;
}): ReactNode {
	const styles = useStyles();
	return <View style={[styles.forecast, inSheet && styles.sheetForecast]}>
		<View style={styles.trend}><TrendIcon trend={line.trend} /></View>
		<View style={styles.words}>
			<Text style={styles.horizon}>{line.horizon}</Text>
			<Text style={styles.text}>{plainStory(line.text)}</Text>
		</View>
	</View>;
}

/** Each plant shows the way its price goes, and keeps the advisor's words folded so the whole market fits on one screen. */
function PlantForecasts({ forecasts }: { forecasts: MarketForecast[] }): ReactNode {
	const styles = useStyles();
	const [openId, setOpenId] = useState<string>();
	return <ExpandableList>
		{forecasts.map(forecast => <ExpandableEntry
			key={forecast.id}
			label={plainStory(forecast.heading)}
			end={<View style={styles.trends}>{forecast.lines.map(line => <TrendIcon key={line.horizon} trend={line.trend} />)}</View>}
			expanded={openId === forecast.id}
			onToggle={(): void => setOpenId(openId === forecast.id ? undefined : forecast.id)}
		>
			{forecast.lines.map(line => <Forecast key={line.horizon} line={line} inSheet />)}
		</ExpandableEntry>)}
	</ExpandableList>;
}

/** The stock exchange report, read as sections rather than as one long parchment. */
export function MarketAnalysis({ outcome }: { outcome: Extract<ShopOutcome, { kind: "marketAnalysis" }> }): ReactNode {
	const styles = useStyles();
	const report = marketReport(outcome);
	return <>
		<Story>{report.intro}</Story>
		<SectionHeader>{report.kingsMoneyTitle}</SectionHeader>
		<ExpandableList>{report.kingsMoney.map(line => <Forecast key={line.horizon} line={line} />)}</ExpandableList>
		<SectionHeader>{report.plantsTitle}</SectionHeader>
		<PlantForecasts forecasts={report.plants} />
		{report.rotation
			? <>
				<SectionHeader>{report.rotation.title}</SectionHeader>
				<View style={styles.notice}><Story>{report.rotation.notice}</Story></View>
				<PlantForecasts forecasts={report.rotation.plants} />
			</>
			: null}
		<Note>{plainStory(report.outro)}</Note>
	</>;
}
