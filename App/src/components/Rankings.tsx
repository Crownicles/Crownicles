import {
	ReactNode, useState
} from "react";
import {
	Pressable, Text, View, type StyleProp, type ViewStyle
} from "react-native";
import { useRouter } from "expo-router";
import {
	useOpenGuild, useOpenPlayer
} from "@/src/navigation/OtherProfiles";
import {
	KingGuardChallenger, TopDataType, TopTiming, RankingEntry
} from "ws-packets/src/objects/Rankings";
import { BossLeaderboardEntry } from "ws-packets/src/objects/BossArchives";
import {
	FoundPlayer, PLAYER_SEARCH_PURPOSES
} from "ws-packets/src/objects/PlayerSearch";
import { TopRes } from "ws-packets/src/fromServer/fight/RankingsRes";
import {
	RankingSelection, useRankings
} from "@/src/store/useRankings";
import { usePlayerSearch } from "@/src/store/usePlayerSearch";
import {
	ClassEmblem, MAX_NAME_LENGTH, playerCaption, PlayerResults
} from "@/src/components/PlayerSearch";
import { SearchField } from "@/src/design/Inputs";
import { gameRules } from "@/src/rules/GameRules";
import { GAME_ENTITIES } from "@/src/store/GameEntities";
import { GameQueryContent } from "@/src/components/GameQueryContent";
import { UnitIcon } from "@/src/components/UnitIcon";
import {
	EmptyState, Note, SectionHeader
} from "@/src/design/Primitives";
import {
	EntryRow, ExpandableList, Standing
} from "@/src/design/Sections";
import { SegmentedControl } from "@/src/design/SegmentedControl";
import { ChevronDown } from "@/src/design/FightIcons";
import {
	FIXED_FRAME_TEXT_SCALE, Theme
} from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { AppIcons } from "@/src/AppIcons";
import { formatNumber } from "@/src/display/Amounts";
import { kingGuardName } from "@/src/display/Fight";
import { i18n } from "@/src/translations/i18n";
import { joinFacts } from "@/src/display/Facts";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";
import {
	useLargeText, useNameLines
} from "@/src/design/useLargeText";

/** Each board counts its own currency, and shows the emoji the rest of the game gives it. */
const RANKING_UNITS: Record<TopDataType, string> = {
	[TopDataType.SCORE]: "score",
	[TopDataType.GLORY]: "glory",
	[TopDataType.GUILD]: "guildPoint"
};
const PODIUM_LAST_RANK = 3;

const useStyles = createStyles(colors => ({
	found: { marginTop: Theme.spacing.lg },
	entry: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.md, minHeight: 64, paddingVertical: Theme.spacing.md, paddingHorizontal: Theme.spacing.md, borderLeftWidth: 3, borderLeftColor: "transparent"
	},
	entrySelf: {
		backgroundColor: colors.greenWash, borderLeftColor: colors.green
	},
	rankBadge: {
		minWidth: 38, height: 30, flexShrink: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: Theme.spacing.sm, backgroundColor: colors.wash, borderRadius: 10
	},
	rankBadgePodium: {
		backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.gold
	},
	rank: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.rowSubtitle, color: colors.muted, fontVariant: ["tabular-nums"]
	},
	rankPodium: { color: colors.goldInk },
	body: {
		flex: 1, minWidth: 0, gap: 3
	},
	name: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.rowTitle, color: colors.ink
	},
	meta: {
		flexDirection: "row", alignItems: "center", gap: 5
	},
	metaText: {
		flex: 1, fontFamily: Theme.fonts.regular, fontSize: Theme.fontSize.rowSubtitle, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.muted
	},
	end: {
		alignItems: "flex-end", maxWidth: "40%", gap: 3, flexShrink: 1
	},

	/** In large text, under the name rather than beside it. */
	endBelow: {
		alignItems: "flex-start", maxWidth: "100%"
	},
	value: {
		flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1
	},
	valueText: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.rowTitle, color: colors.ink, fontVariant: ["tabular-nums"], flexShrink: 1
	},
	self: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.caption, color: colors.greenInk
	},
	pagination: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.md, paddingBottom: Theme.spacing.md
	},
	pageLabel: {
		flex: 1, minHeight: 40, justifyContent: "center"
	},
	page: {
		textAlign: "center", fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.caption, color: colors.muted
	},
	pageAction: { color: colors.blue },
	pageButton: {
		width: 40, height: 40, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash, borderRadius: Theme.pillRadius
	},
	pageButtonDisabled: { opacity: 0.35 },
	pressed: { opacity: 0.7 },
	previousArrow: { transform: [{ rotate: "90deg" }] },
	nextArrow: { transform: [{ rotate: "-90deg" }] }
}));

/** The badges a ranked player carries: their league, where they travel, what ails them. */
function entryIcons(entry: RankingEntry): string[] {
	const paths: string[] = [];
	if (entry.leagueId !== undefined) {
		paths.push(`leagues.${entry.leagueId}`);
	}
	if (entry.mapType) {
		paths.push(`mapTypes.${entry.mapType}`);
	}
	if (entry.effectId) {
		paths.push(`effects.${entry.effectId}`);
	}
	return paths.map(path => AppIcons.getIconOrNull(path)).filter(icon => icon !== null);
}

function entryMeta(entry: RankingEntry): string {
	const labels = [i18n.t("app:guild.level", { level: entry.level })];
	if (entry.leagueId !== undefined) {
		labels.push(i18n.t(`models:leagues.${entry.leagueId}`));
	}
	if (entry.afk) {
		labels.push(i18n.t("app:arena.rankings.inactive"));
	}
	return joinFacts(labels);
}

/** The page the player sits on, so the list can jump straight to it instead of being paged through. */
function playerPage(data: TopRes): number | undefined {
	return data.contextRank ? Math.ceil(data.contextRank / data.elementsPerPage) : undefined;
}

function RankingStanding({
	data, onPage
}: {
	data: TopRes; onPage: (page: number) => void;
}): ReactNode {
	const target = playerPage(data);
	const reachable = target !== undefined && target !== data.pageNumber;
	return <Standing
		testID="ranking-standing"
		emblem={<UnitIcon unit={RANKING_UNITS[data.dataType]} size={30} />}
		caption={i18n.t("app:arena.rankings.yourPlace")}
		title={data.contextRank ? formatNumber(data.contextRank) : i18n.t("app:profile.values.unranked")}
		subtitle={i18n.t("app:arena.rankings.ofTotal", {
			count: data.totalElements, total: formatNumber(data.totalElements)
		})}
		{...reachable
			? {
				onPress: (): void => onPage(target), accessibilityLabel: i18n.t("app:arena.rankings.goToMyPage")
			}
			: {}}
	/>;
}

type RankingLink = {
	label: string; open: () => void;
};
type RankingNavigation = {
	router: ReturnType<typeof useRouter>; openPlayer: (playerRef: string) => void; openGuild: (name: string) => void;
};

/** A ranked player, named by an opaque handle on their account. */
type RankedPlayer = {
	name?: string; playerRef: string; sameContext: boolean;
};

/** Where a player's row leads: one's own row goes to one's own tab, with everything only they can do there. */
function playerLink(player: RankedPlayer, {
	router, openPlayer
}: RankingNavigation): RankingLink {
	return {
		label: i18n.t("app:arena.rankings.openProfile", { name: player.name || i18n.t("error:unknownPlayer") }),
		open: (): void => player.sameContext ? router.navigate("/profile") : openPlayer(player.playerRef)
	};
}

function rankingLink(entry: RankingEntry, dataType: TopDataType, navigation: RankingNavigation): RankingLink | undefined {
	if (dataType === TopDataType.GUILD) {
		if (!entry.name) {
			return undefined;
		}
		const name = entry.name;
		return {
			label: i18n.t("app:arena.rankings.openGuild", { name }),
			open: (): void => entry.sameContext ? navigation.router.navigate("/guild") : navigation.openGuild(name)
		};
	}
	const { playerRef } = entry;
	return playerRef
		? playerLink({
			...entry, playerRef
		}, navigation)
		: undefined;
}

function useRankingNavigation(): RankingNavigation {
	return {
		router: useRouter(), openPlayer: useOpenPlayer(), openGuild: useOpenGuild()
	};
}

/** A line of a board: its rank, who holds it and what they are worth there; one's own line stands out. */
type RankedLine = {
	rank: number;
	name: string;
	sameContext: boolean;
	value: string;
	unit?: string;
	meta?: ReactNode;
	link?: RankingLink;
};

function RankedRow({ line }: { line: RankedLine }): ReactNode {
	const styles = useStyles();
	const nameLines = useNameLines();
	const largeText = useLargeText();
	const podium = line.rank <= PODIUM_LAST_RANK;
	const worth = <View style={[styles.end, largeText && styles.endBelow]}>
		<View style={styles.value}>
			<Text style={styles.valueText} numberOfLines={1}>{line.value}</Text>
			{line.unit ? <UnitIcon unit={line.unit} size={12} /> : null}
		</View>
		{line.sameContext ? <Text style={styles.self}>{i18n.t("app:arena.you")}</Text> : null}
	</View>;
	const row = <>
		<View style={[styles.rankBadge, podium && styles.rankBadgePodium]}>
			<Text style={[styles.rank, podium && styles.rankPodium]} numberOfLines={1} maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE}>{formatNumber(line.rank)}</Text>
		</View>
		<View style={styles.body}>
			<Text style={styles.name} {...nameLines}>{line.name}</Text>
			{line.meta}
			{largeText ? worth : null}
		</View>
		{largeText ? null : worth}
	</>;
	const { link } = line;
	if (!link) {
		return <View style={[styles.entry, line.sameContext && styles.entrySelf]}>{row}</View>;
	}
	return <Pressable
		accessibilityRole="button"
		accessibilityLabel={link.label}
		onPress={link.open}
		style={({ pressed }): StyleProp<ViewStyle> => [
			styles.entry,
			line.sameContext && styles.entrySelf,
			pressed && styles.pressed
		]}
	>{row}</Pressable>;
}

function RankingRow({
	entry, dataType
}: {
	entry: RankingEntry; dataType: TopDataType;
}): ReactNode {
	const styles = useStyles();
	const nameLines = useNameLines();
	const link = rankingLink(entry, dataType, useRankingNavigation());
	return <RankedRow line={{
		rank: entry.rank,
		name: entry.name || i18n.t("error:unknownPlayer"),
		sameContext: entry.sameContext,
		value: formatNumber(entry.value),
		unit: RANKING_UNITS[dataType],
		meta: <View style={styles.meta}>
			{entryIcons(entry).map(icon => <TwemojiIcon key={icon} emoji={icon} size={12} />)}
			<Text style={styles.metaText} {...nameLines}>{entryMeta(entry)}</Text>
		</View>,
		...link ? { link } : {}
	}} />;
}

/** The roll of honour of the king guards, in the hand of the other boards: the strongest guard each player beat. */
export function KingGuardRollRow({
	challenger, rank
}: {
	challenger: KingGuardChallenger; rank: number;
}): ReactNode {
	const styles = useStyles();
	const nameLines = useNameLines();
	const link = playerLink(challenger, useRankingNavigation());
	return <RankedRow line={{
		rank,
		name: challenger.name || i18n.t("error:unknownPlayer"),
		sameContext: challenger.sameContext,
		value: i18n.t("app:battle.level", { level: challenger.guard.level }),
		meta: <View style={styles.meta}><Text style={styles.metaText} {...nameLines}>{kingGuardName(challenger.guard.id)}</Text></View>,
		link
	}} />;
}

/** The champions of a final boss: the highest level each player beat it at, the fewest turns first. */
export function BossChampionRow({
	champion, rank
}: {
	champion: BossLeaderboardEntry; rank: number;
}): ReactNode {
	const styles = useStyles();
	const nameLines = useNameLines();
	const link = playerLink(champion, useRankingNavigation());
	return <RankedRow line={{
		rank,
		name: champion.name || i18n.t("error:unknownPlayer"),
		sameContext: champion.sameContext,
		value: i18n.t("app:battle.level", { level: champion.monsterLevel }),
		meta: <View style={styles.meta}><Text style={styles.metaText} {...nameLines}>{i18n.t("app:archivist.turns", { count: champion.turns })}</Text></View>,
		link
	}} />;
}

function PageArrow({
	label, arrow, disabled, onPress
}: {
	label: string; arrow: StyleProp<ViewStyle>; disabled: boolean; onPress: () => void;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	return <Pressable
		accessibilityRole="button"
		accessibilityLabel={label}
		accessibilityState={{ disabled }}
		disabled={disabled}
		onPress={onPress}
		style={({ pressed }) => [
			styles.pageButton,
			disabled && styles.pageButtonDisabled,
			pressed && styles.pressed
		]}
	><View style={arrow}><ChevronDown size={18} color={colors.ink} /></View></Pressable>;
}

function RankingPagination({
	page, lastPage, onPage
}: {
	page: number; lastPage: number; onPage: (page: number) => void;
}): ReactNode {
	const styles = useStyles();
	const atStart = page <= 1;
	return <View style={styles.pagination}>
		<PageArrow label={i18n.t("app:arena.rankings.previous")} arrow={styles.previousArrow} disabled={atStart} onPress={(): void => onPage(page - 1)} />
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={i18n.t("app:arena.rankings.backToFirst")}
			accessibilityState={{ disabled: atStart }}
			disabled={atStart}
			onPress={(): void => onPage(1)}
			style={styles.pageLabel}
		><Text style={[styles.page, !atStart && styles.pageAction]}>{i18n.t(atStart ? "app:arena.rankings.page" : "app:arena.rankings.pageWithReset", {
				page, total: lastPage
			})}</Text></Pressable>
		<PageArrow label={i18n.t("app:arena.rankings.next")} arrow={styles.nextArrow} disabled={page >= lastPage} onPress={(): void => onPage(page + 1)} />
	</View>;
}

export function RankingsContent({
	data, onPage
}: {
	data: TopRes; onPage: (page: number) => void;
}): ReactNode {
	const lastPage = Math.max(1, Math.ceil(data.totalElements / data.elementsPerPage));
	return <>
		<RankingStanding data={data} onPage={onPage} />
		{data.needFight ? <Note>{i18n.t("app:arena.rankings.needFight", { count: data.needFight })}</Note> : null}
		{!data.contextRank && !data.canBeRanked ? <Note>{i18n.t("app:arena.rankings.unavailable")}</Note> : null}
		<SectionHeader first>{i18n.t("app:arena.rankings.positions")}</SectionHeader>
		{lastPage > 1 ? <RankingPagination page={data.pageNumber} lastPage={lastPage} onPage={onPage} /> : null}
		{data.elements.length
			? <ExpandableList>{data.elements.map(entry => <RankingRow key={entry.rank} entry={entry} dataType={data.dataType} />)}</ExpandableList>
			: <ExpandableList><EmptyState>{i18n.t("app:arena.rankings.empty")}</EmptyState></ExpandableList>}
	</>;
}

/** Glory is a weekly race; the other boards open on the all-time standings. */
function selectionFor(dataType: TopDataType): RankingSelection {
	return {
		dataType, timing: dataType === TopDataType.GLORY ? TopTiming.WEEK : TopTiming.ALL_TIME
	};
}

/** The boards of the game, one at a time. */
function Boards({
	selection, onSelect
}: {
	selection: RankingSelection; onSelect: (selection: RankingSelection) => void;
}): ReactNode {
	const state = useRankings(selection);
	return <>
		<SegmentedControl label={i18n.t("app:arena.rankings.title")} value={selection.dataType} onChange={(dataType: TopDataType): void => onSelect(selectionFor(dataType))} options={Object.values(TopDataType).map(value => ({
			value, label: i18n.t(`app:arena.rankings.types.${value}`), icon: AppIcons.getIcon(`unitValues.${RANKING_UNITS[value]}`)
		}))} />
		{selection.dataType === TopDataType.SCORE
			? <SegmentedControl label={i18n.t("app:arena.rankings.period")} value={selection.timing} onChange={(timing): void => onSelect({
				dataType: selection.dataType, timing
			})} options={Object.values(TopTiming).map(value => ({
				value, label: i18n.t(`app:arena.rankings.timings.${value}`)
			}))} />
			: null}
		<GameQueryContent state={state} entity={GAME_ENTITIES.RANKINGS}>{packet => <RankingsContent data={packet} onPage={(page): void => onSelect({
			...selection, page
		})} />}</GameQueryContent>
	</>;
}

function FoundProfile({ player }: { player: FoundPlayer }): ReactNode {
	const link = playerLink({
		...player, sameContext: player.self === true
	}, useRankingNavigation());
	return <EntryRow emblem={<ClassEmblem classId={player.classId} />} title={player.name} subtitle={playerCaption(player)} onPress={link.open} />;
}

/** Whoever is looked for takes the place of the boards, which come back as they were once the field is empty. */
function BoardsWithSearch({
	minLength, children
}: {
	minLength: number; children: ReactNode;
}): ReactNode {
	const styles = useStyles();
	const {
		text, state, type, retry
	} = usePlayerSearch(PLAYER_SEARCH_PURPOSES.PROFILE, minLength);
	return <>
		<SearchField label={i18n.t("app:playerSearch.find")} value={text} onChangeText={type} maxLength={MAX_NAME_LENGTH} onSubmitEditing={retry} />
		{state.status === "idle"
			? children
			: <View style={styles.found}><PlayerResults state={state} onRetry={retry} row={(player): ReactNode => <FoundProfile key={player.playerRef} player={player} />} /></View>}
	</>;
}

export function Rankings({ initialType = TopDataType.SCORE }: { initialType?: TopDataType }): ReactNode {
	const [selection, setSelection] = useState<RankingSelection>(() => selectionFor(initialType));
	const { playerSearch } = gameRules();
	const boards = <Boards selection={selection} onSelect={setSelection} />;
	return playerSearch?.purposes?.includes(PLAYER_SEARCH_PURPOSES.PROFILE)
		? <BoardsWithSearch minLength={playerSearch.minLength}>{boards}</BoardsWithSearch>
		: boards;
}

export function GloryRankings(): ReactNode {
	return <Rankings initialType={TopDataType.GLORY} />;
}

export function GuildRankings(): ReactNode {
	return <Rankings initialType={TopDataType.GUILD} />;
}
