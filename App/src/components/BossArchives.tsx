import {
	ReactNode, useState
} from "react";
import { makeFromClientPacket } from "ws-packets/src/MakePackets";
import {
	BossLeaderboardReq, BossRecordsReq
} from "ws-packets/src/fromClient/BossArchivesReq";
import {
	BossLeaderboardRes, BossRecordsRes
} from "ws-packets/src/fromServer/fight/BossArchivesRes";
import {
	BossPersonalRecord, FINAL_BOSS_IDS, FinalBossId
} from "ws-packets/src/objects/BossArchives";
import { AppIcons } from "@/src/AppIcons";
import { GameQueryContent } from "@/src/components/GameQueryContent";
import { BossChampionRow } from "@/src/components/Rankings";
import {
	EmptyState, Note, SectionHeader
} from "@/src/design/Primitives";
import {
	ExpandableEntry, ExpandableList, Fact
} from "@/src/design/Sections";
import { SegmentedControl } from "@/src/design/SegmentedControl";
import { Story } from "@/src/design/Story";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { useExpandedEntry } from "@/src/design/useExpandedEntry";
import { formatNumber } from "@/src/display/Amounts";
import { className } from "@/src/display/Classes";
import { joinFacts } from "@/src/display/Facts";
import {
	fightActionName, monsterName
} from "@/src/display/Fight";
import { missionDate } from "@/src/display/Missions";
import { GameClient } from "@/src/networking/GameClient";
import { GAME_ENTITIES } from "@/src/store/GameEntities";
import { useGameQuery } from "@/src/store/useGameQuery";
import { i18n } from "@/src/translations/i18n";

const ARCHIVE_VIEWS = {
	PERSONAL: "personal", LEADERBOARDS: "leaderboards"
} as const;
type ArchiveView = typeof ARCHIVE_VIEWS[keyof typeof ARCHIVE_VIEWS];

const BOSS_IDS = Object.values(FINAL_BOSS_IDS);

function BossEmblem({ bossId }: { bossId: FinalBossId }): ReactNode {
	return <TwemojiIcon emoji={AppIcons.getIcon(`monsters.${bossId}`)} size={Theme.dimensions.rowEmblem} />;
}

/** The kept account of a victory: its circumstances, then the archivist's telling of it. */
function RecordDetails({ record }: { record: BossPersonalRecord }): ReactNode {
	const { favouriteAction } = record;
	return <>
		<Story>{i18n.t("commands:report.city.bossArchivist.personal.story", { context: record.story })}</Story>
		<ExpandableList>
			<Fact label={i18n.t("app:archivist.class")} value={className(record.classId)} />
			<Fact label={i18n.t("app:archivist.date")} value={missionDate(record.date)} />
			{favouriteAction
				? <Fact label={i18n.t("app:archivist.favouriteAction")} value={i18n.t("app:archivist.actionUses", {
					action: fightActionName(favouriteAction.actionId), uses: formatNumber(favouriteAction.count)
				})} />
				: null}
		</ExpandableList>
	</>;
}

/** Every final boss, beaten or not: an empty page tells the player there is a first victory to win. */
function PersonalRecords({ records }: { records: BossPersonalRecord[] }): ReactNode {
	const unfolding = useExpandedEntry<FinalBossId>();
	return <>
		<Note>{i18n.t("commands:report.city.bossArchivist.personal.description")}</Note>
		<ExpandableList>{BOSS_IDS.map(bossId => {
			const record = records.find(candidate => candidate.monsterId === bossId);
			return <ExpandableEntry
				key={bossId}
				emblem={<BossEmblem bossId={bossId} />}
				label={monsterName(bossId)}
				caption={record
					? joinFacts([i18n.t("app:battle.level", { level: record.monsterLevel }), i18n.t("app:archivist.turns", { count: record.turns })])
					: i18n.t("app:archivist.noVictory")}
				expanded={unfolding.isExpanded(bossId)}
				onToggle={(): void => unfolding.toggle(bossId)}
				testID={`boss-record-${bossId}`}
			>
				{record
					? <RecordDetails record={record} />
					: <Story>{i18n.t("commands:report.city.bossArchivist.personal.noRecord", { boss: monsterName(bossId) })}</Story>}
			</ExpandableEntry>;
		})}</ExpandableList>
	</>;
}

/** The champions of one boss with one class; each pair is a reading of its own. */
function Champions({
	bossId, classId
}: {
	bossId: FinalBossId; classId: number;
}): ReactNode {
	const state = useGameQuery(GAME_ENTITIES.BOSS_LEADERBOARD, () => GameClient.request(makeFromClientPacket(BossLeaderboardReq, {
		monsterId: bossId, classId
	}), BossLeaderboardRes), `${bossId}:${classId}`);
	return <GameQueryContent state={state} entity={GAME_ENTITIES.BOSS_LEADERBOARD}>{packet => <ExpandableList>
		{packet.entries.length === 0
			? <EmptyState>{i18n.t("commands:report.city.bossArchivist.leaderboard.empty")}</EmptyState>
			: packet.entries.map((champion, index) => <BossChampionRow key={champion.playerRef} champion={champion} rank={index + 1} />)}
	</ExpandableList>}</GameQueryContent>;
}

function Leaderboards({ classIds }: { classIds: number[] }): ReactNode {
	const [bossId, setBossId] = useState<FinalBossId>(BOSS_IDS[0]);
	const [classId, setClassId] = useState(classIds[0]);
	if (classId === undefined) {
		return <Note>{i18n.t("app:archivist.closed")}</Note>;
	}
	return <>
		<Note>{i18n.t("commands:report.city.bossArchivist.leaderboard.description")}</Note>
		<SectionHeader first action={{ hint: monsterName(bossId) }}>{i18n.t("app:archivist.boss")}</SectionHeader>
		<SegmentedControl iconsOnly label={i18n.t("app:archivist.boss")} value={bossId} onChange={setBossId} options={BOSS_IDS.map(value => ({
			value, label: monsterName(value), icon: AppIcons.getIcon(`monsters.${value}`)
		}))} />
		<SectionHeader action={{ hint: i18n.t(`models:classes.${classId}`) }}>{i18n.t("app:archivist.class")}</SectionHeader>
		<SegmentedControl iconsOnly label={i18n.t("app:archivist.class")} value={String(classId)} onChange={(value): void => setClassId(Number(value))} options={classIds.map(value => ({
			value: String(value), label: i18n.t(`models:classes.${value}`), icon: AppIcons.getIcon(`classes.${value}`)
		}))} />
		<SectionHeader>{i18n.t("app:archivist.champions")}</SectionHeader>
		<Champions bossId={bossId} classId={classId} />
	</>;
}

export function BossArchivesContent({ archives }: { archives: BossRecordsRes }): ReactNode {
	const [view, setView] = useState<ArchiveView>(ARCHIVE_VIEWS.PERSONAL);
	return <>
		<SegmentedControl label={i18n.t("commands:report.city.bossArchivist.serviceTitle")} value={view} onChange={setView} options={Object.values(ARCHIVE_VIEWS).map(value => ({
			value, label: i18n.t(`app:archivist.views.${value}`)
		}))} />
		{view === ARCHIVE_VIEWS.PERSONAL
			? <PersonalRecords records={archives.personalRecords} />
			: <Leaderboards classIds={archives.leaderboardClassIds} />}
	</>;
}

/** The castle's archivist: the player's greatest victories over the bosses of the last islands, and the champions of each class. */
export function BossArchives(): ReactNode {
	const state = useGameQuery(GAME_ENTITIES.BOSS_RECORDS, () => GameClient.request(makeFromClientPacket(BossRecordsReq, {}), BossRecordsRes));
	return <GameQueryContent state={state} entity={GAME_ENTITIES.BOSS_RECORDS}>{packet => <BossArchivesContent archives={packet} />}</GameQueryContent>;
}
