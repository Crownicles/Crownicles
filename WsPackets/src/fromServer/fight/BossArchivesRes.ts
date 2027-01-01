import { FromServerPacket } from "../FromServerPacket";
import {
	BossLeaderboardEntry, BossPersonalRecord, FinalBossId
} from "../../objects/BossArchives";

export class BossRecordsRes extends FromServerPacket {
	public static readonly wireName = "BossRecordsRes";

	/** One per boss the player ever beat. */
	personalRecords!: BossPersonalRecord[];

	/** The classes the leaderboards are kept for, those of the last tier; empty away from the archivist. */
	leaderboardClassIds!: number[];
}
export class BossLeaderboardRes extends FromServerPacket {
	public static readonly wireName = "BossLeaderboardRes";

	monsterId!: FinalBossId;

	classId!: number;

	entries!: BossLeaderboardEntry[];
}
