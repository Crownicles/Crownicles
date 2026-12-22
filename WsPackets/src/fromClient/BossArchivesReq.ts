import { FromClientPacket } from "./FromClientPacket";
import { FinalBossId } from "../objects/BossArchives";

export class BossRecordsReq extends FromClientPacket {
	public static readonly wireName = "BossRecordsReq";
}
export class BossLeaderboardReq extends FromClientPacket {
	public static readonly wireName = "BossLeaderboardReq";

	monsterId!: FinalBossId;

	classId!: number;
}
