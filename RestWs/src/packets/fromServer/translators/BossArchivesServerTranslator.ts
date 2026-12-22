import { fromServerTranslator } from "../FromServerTranslator";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportBossLeaderboardRes, CommandReportBossPersonalRecordsRes
} from "../../../../../Lib/src/packets/commands/CommandReportPacket";
import {
	PveBossLeaderboardEntry, PveBossPersonalRecord
} from "../../../../../Lib/src/types/PveBossRecord";
import {
	dominantBossRecordAction, pveBossRecordStory
} from "../../../../../Lib/src/utils/PveBossRecordUtils";
import { asSeconds } from "../../../../../Lib/src/types/TimeTypes";
import { secondsToMilliseconds } from "../../../../../Lib/src/utils/TimeUtils";
import {
	BossLeaderboardRes, BossRecordsRes
} from "../../../../../WsPackets/src/fromServer/fight/BossArchivesRes";
import {
	BossLeaderboardEntry, BossPersonalRecord
} from "../../../../../WsPackets/src/objects/BossArchives";
import { asyncMakeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import { resolvePlayerName } from "../PlayerDisplay";
import { playerReference } from "../../../services/PlayerReference";

function personalRecord(record: PveBossPersonalRecord): BossPersonalRecord {
	const favouriteAction = dominantBossRecordAction(record);
	return {
		monsterId: record.monsterId,
		monsterLevel: record.monsterLevel,
		classId: record.classId,
		turns: record.turns,
		date: secondsToMilliseconds(asSeconds(record.date)),
		story: pveBossRecordStory(record.turns),
		...favouriteAction ? { favouriteAction } : {}
	};
}

async function leaderboardEntry(entry: PveBossLeaderboardEntry, viewerKeycloakId: string | undefined): Promise<BossLeaderboardEntry> {
	const name = await resolvePlayerName(entry.playerKeycloakId);
	return {
		playerRef: playerReference(entry.playerKeycloakId),
		sameContext: entry.playerKeycloakId === viewerKeycloakId,
		monsterLevel: entry.monsterLevel,
		turns: entry.turns,
		...name ? { name } : {}
	};
}

export default class BossArchivesServerTranslator {
	@fromServerTranslator(CommandReportBossPersonalRecordsRes, BossRecordsRes)
	public static records(_context: PacketContext, packet: CommandReportBossPersonalRecordsRes): Promise<BossRecordsRes> {
		return asyncMakeFromServerPacket(BossRecordsRes, {
			personalRecords: packet.personalRecords.map(personalRecord),
			leaderboardClassIds: packet.maximumTierClassIds
		});
	}

	@fromServerTranslator(CommandReportBossLeaderboardRes, BossLeaderboardRes)
	public static async leaderboard(context: PacketContext, packet: CommandReportBossLeaderboardRes): Promise<BossLeaderboardRes> {
		return asyncMakeFromServerPacket(BossLeaderboardRes, {
			monsterId: packet.monsterId,
			classId: packet.classId,
			entries: await Promise.all(packet.entries.map(entry => leaderboardEntry(entry, context.keycloakId)))
		});
	}
}
