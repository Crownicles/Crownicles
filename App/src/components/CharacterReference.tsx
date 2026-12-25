import { ReactNode } from "react";
import {
	Linking, Pressable, Text, View
} from "react-native";
import { useRouter } from "expo-router";
import { makeFromClientPacket } from "ws-packets/src/MakePackets";
import { RarityReq } from "ws-packets/src/fromClient/RarityReq";
import { BlessingReq } from "ws-packets/src/fromClient/BlessingReq";
import { RarityRes } from "ws-packets/src/fromServer/character/RarityRes";
import { BlessingRes } from "ws-packets/src/fromServer/character/BlessingRes";
import { BlessingType } from "ws-packets/src/objects/BlessingType";
import { ItemRarity } from "ws-packets/src/objects/ItemRarity";
import {
	Badge, BADGE_CODES
} from "ws-packets/src/objects/Badge";
import { COMMAND_REJECTIONS } from "ws-packets/src/objects/CommandRejection";
import { GameClient } from "@/src/networking/GameClient";
import { GAME_ENTITIES } from "@/src/store/GameEntities";
import { useGameQuery } from "@/src/store/useGameQuery";
import { useGameDeadline } from "@/src/store/useGameDeadline";
import { usePlayerProfile } from "@/src/store/usePlayerProfile";
import { GameQueryContent } from "@/src/components/GameQueryContent";
import { FightGauge } from "@/src/components/FightGauge";
import { gaugeEmoji } from "@/src/components/Guild";
import {
	Note, SectionHeader
} from "@/src/design/Primitives";
import {
	ActionBanner, EntryRow, ExpandableList, Fact, Figure, Figures, Standing
} from "@/src/design/Sections";
import {
	BookOpen, Footprints
} from "@/src/design/FightIcons";
import {
	FarewellEmblem, FarewellPage, useMotionLoop
} from "@/src/design/Farewell";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { AppIcons } from "@/src/AppIcons";
import { formatNumber } from "@/src/display/Amounts";
import { formatTimeLeft } from "@/src/display/KingChallenge";
import { useCurrentTime } from "@/src/store/useCurrentTime";
import { useHelpRead } from "@/src/store/useHelpRead";
import { ADVENTURE_HOME } from "@/src/navigation/AdventureTools";
import { i18n } from "@/src/translations/i18n";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";

const HIDDEN_BADGES = new Set<Badge>([BADGE_CODES.DONOR, BADGE_CODES.VOTER]);
export const VISIBLE_BADGES = Object.values(BADGE_CODES).filter(badge => !HIDDEN_BADGES.has(badge));
const BLESSING_EMBLEM_SIZE = 40;
const BADGE_EMOJI_SIZE = 28;
const GUIDE_URL = "https://guide.crownicles.com";

/** The altar glows softly while the player has yet to come across it. */
const ORACLE_MOTION = {
	glowMs: 2600, altar: 60
} as const;

const useStyles = createStyles(colors => ({
	badges: {
		flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Theme.spacing.md, padding: Theme.spacing.lg
	},
	noBadge: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, color: colors.muted
	},
	pressed: { opacity: 0.7 }
}));

export function RarityContent({ rarities }: { rarities: number[] }): ReactNode {
	if (rarities.length === 0) {
		return <Note>{i18n.t("app:reference.empty")}</Note>;
	}
	return <ExpandableList>{Object.entries(rarities).map(([rarity, percentage]) => <EntryRow key={rarity}
		title={i18n.t(`items:rarities.${rarity}`)}
		end={Number(rarity) === ItemRarity.BASIC ? i18n.t("commands:rarity.earlyAvailable") : i18n.t("app:reference.percentage", { value: percentage })}
	/>)}</ExpandableList>;
}

export function Rarity(): ReactNode {
	const state = useGameQuery(GAME_ENTITIES.RARITY, () => GameClient.request(makeFromClientPacket(RarityReq, {}), RarityRes));
	return <GameQueryContent state={state} entity={GAME_ENTITIES.RARITY}>{data => <RarityContent rarities={data.rarities} />}</GameQueryContent>;
}

/** The page counts in hours: a minute is soon enough to refresh it. */
const BLESSING_CLOCK_MS = 60_000;

function blessingTimeLeft(date: number, now: number): string {
	return i18n.t("app:kingChallenge.resetIn", { duration: formatTimeLeft(date - now) });
}

/** The people and dates behind a blessing, each shown only when the server sent it. */
function blessingDetails(data: BlessingRes, active: boolean, now: number): {
	label: string; value: string;
}[] {
	const triggeredBy = data.triggeredBySky ? i18n.t("commands:blessing.skyTrigger") : data.lastTriggeredBy;
	return [
		...active && data.blessingEndAt
			? [
				{
					label: i18n.t("app:reference.blessing.endsAt"), value: blessingTimeLeft(data.blessingEndAt, now)
				}
			]
			: [],
		...!active && data.poolExpiresAt > 0
			? [
				{
					label: i18n.t("app:reference.blessing.expiresAt"), value: blessingTimeLeft(data.poolExpiresAt, now)
				}
			]
			: [],
		...triggeredBy
			? [
				{
					label: i18n.t("app:reference.blessing.triggeredBy"), value: triggeredBy
				}
			]
			: [],
		...data.topContributor
			? [
				{
					label: i18n.t("app:reference.blessing.topContributor"), value: data.topContributor
				}
			]
			: []
	];
}

function blessingFigures(data: BlessingRes): Figure[] {
	return [
		{
			caption: i18n.t("app:reference.blessing.contributors"), value: formatNumber(data.totalContributors)
		},
		...data.topContributorAmount === undefined
			? []
			: [
				{
					caption: i18n.t("app:reference.blessing.topAmount"), value: formatNumber(data.topContributorAmount), unit: "money"
				}
			]
	];
}

export function BlessingContent({ data }: { data: BlessingRes }): ReactNode {
	const colors = useColors();
	const now = useCurrentTime(BLESSING_CLOCK_MS);
	const active = data.activeBlessingType !== BlessingType.NONE;
	const details = blessingDetails(data, active, now);
	return <>
		<Standing
			emblem={<TwemojiIcon emoji={AppIcons.getIcon("smallEvents.altar")} size={BLESSING_EMBLEM_SIZE} />}
			caption={i18n.t(active ? "app:reference.blessing.active" : "app:reference.blessing.next")}
			title={active ? i18n.t(`bot:blessingNames.${data.activeBlessingType}`) : i18n.t("app:reference.blessing.pool")}
			{...active ? { subtitle: i18n.t(`bot:blessingEffects.${data.activeBlessingType}`) } : {}}
		>
			{active
				? null
				: <FightGauge
					label={i18n.t("app:missions.progress")}
					value={data.poolAmount}
					max={data.poolThreshold}
					color={colors.gold}
					{...gaugeEmoji("unitValues.money")}
				/>}
			<Figures items={blessingFigures(data)} />
		</Standing>
		{details.length > 0 ? <ExpandableList>{details.map(detail => <Fact key={detail.label} label={detail.label} value={detail.value} />)}</ExpandableList> : null}
	</>;
}

/** Nothing to retry before the Oracle is met: the page says where its altar stands instead. */
function OracleUnmet(): ReactNode {
	const router = useRouter();
	const colors = useColors();
	const glow = useMotionLoop(ORACLE_MOTION.glowMs, true);
	return <>
		<FarewellPage
			emblem={<FarewellEmblem pulse={glow} haloColor={colors.goldWash}>
				<TwemojiIcon emoji={AppIcons.getIcon("smallEvents.altar")} size={ORACLE_MOTION.altar} />
			</FarewellEmblem>}
			eyebrow={i18n.t("app:profile.titles.blessing")}
			eyebrowColor={colors.goldInk}
			title={i18n.t("app:reference.blessing.unmet.title")}
			description={i18n.t("app:reference.blessing.unmet.description")}
		/>
		<ActionBanner icon={Footprints} label={i18n.t("app:reference.blessing.unmet.continue")} onPress={(): void => router.navigate(ADVENTURE_HOME)} />
	</>;
}

export function Blessing(): ReactNode {
	const state = useGameQuery(GAME_ENTITIES.BLESSING, () => GameClient.request(makeFromClientPacket(BlessingReq, {}), BlessingRes));
	const deadline = state.status === "ready" ? state.data.blessingEndAt ?? state.data.poolExpiresAt : null;
	useGameDeadline(GAME_ENTITIES.BLESSING, deadline);
	if (state.status === "failed" && state.rejection?.type === COMMAND_REJECTIONS.ORACLE) {
		return <OracleUnmet />;
	}
	return <GameQueryContent state={state} entity={GAME_ENTITIES.BLESSING}>{data => <BlessingContent data={data} />}</GameQueryContent>;
}

export function BadgesContent({ badges }: { badges: string[] }): ReactNode {
	const owned = new Set(badges);

	// The ones earned come first, so a handful of badges is not lost among the thirty that remain to be won.
	const ordered = [...VISIBLE_BADGES].sort((first, second) => Number(owned.has(second)) - Number(owned.has(first)));
	return <ExpandableList>{ordered.map(badge => <EntryRow key={badge}
		disabled={!owned.has(badge)}
		emblem={<TwemojiIcon emoji={AppIcons.getIcon(`badges.${badge}`)} size={Theme.dimensions.headerIcon} />}
		title={i18n.t(`app:reference.badges.names.${badge}`)} end={i18n.t(owned.has(badge) ? "app:inventory.owned" : "app:inventory.absent")}
	/>)}</ExpandableList>;
}

/** The badges earned, shown as their emojis; on the player's own profile a tap opens what each one means. */
export function ProfileBadges({
	badges, onOpen
}: {
	badges: string[]; onOpen?: () => void;
}): ReactNode {
	const styles = useStyles();
	const earned = VISIBLE_BADGES.filter(badge => badges.includes(badge));
	const content = earned.length === 0
		? <Text style={styles.noBadge}>{i18n.t(onOpen ? "app:reference.badges.none" : "app:reference.badges.noneOther")}</Text>
		: earned.map(badge => <TwemojiIcon key={badge} emoji={AppIcons.getIcon(`badges.${badge}`)} size={BADGE_EMOJI_SIZE} />);
	return <>
		<SectionHeader action={{ hint: i18n.t("app:profile.formats.progress", {
			value: earned.length, max: VISIBLE_BADGES.length
		}) }}>{i18n.t("app:profile.titles.badges")}</SectionHeader>
		<ExpandableList>
			{onOpen
				? <Pressable accessibilityRole="button" accessibilityLabel={i18n.t("app:profile.titles.badges")} onPress={onOpen} style={({ pressed }): object[] => [styles.badges, pressed && styles.pressed].filter(Boolean) as object[]}>{content}</Pressable>
				: <View style={styles.badges}>{content}</View>}
		</ExpandableList>
	</>;
}

export function Badges(): ReactNode {
	const state = usePlayerProfile();
	return <GameQueryContent state={state} entity={GAME_ENTITIES.PROFILE}>{data => <>
		<Note>{i18n.t("app:reference.badges.total", {
			count: VISIBLE_BADGES.filter(badge => data.badges.includes(badge)).length, total: VISIBLE_BADGES.length
		})}</Note>
		<BadgesContent badges={data.badges} />
	</>}</GameQueryContent>;
}

/** Everything a player may want to look up: the online guide first, then the tables the game never explains by itself. */
export function Guide(): ReactNode {
	useHelpRead();
	return <>
		<ActionBanner icon={BookOpen} label={i18n.t("app:reference.guide")} onPress={(): void => {
			Linking.openURL(GUIDE_URL).catch(console.error);
		}} />
		<SectionHeader>{i18n.t("app:profile.titles.rarity")}</SectionHeader>
		<Rarity />
	</>;
}
