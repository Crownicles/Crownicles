import { collectorsStore } from "@/src/collectors/CollectorsStore";
import { reportEventStore } from "@/src/collectors/ReportEventStore";
import { journeyStore } from "@/src/journey/JourneyStore";
import { fightStore } from "@/src/store/FightStore";
import { foundItemStore } from "@/src/store/FoundItemStore";
import { gameNoticeStore } from "@/src/store/GameNoticeStore";
import { guildFoundingDraft } from "@/src/store/GuildFoundingDraft";
import { memorableMomentStore } from "@/src/store/MemorableMomentStore";
import { missionRewardsStore } from "@/src/store/MissionRewardsStore";
import { newsStore } from "@/src/store/NewsStore";
import { PushedAnnouncementStore } from "@/src/store/PushedAnnouncementStore";

/** Forgets everything kept in memory about the player who leaves: the next one to sign in starts from nothing. */
export function resetPlayerStores(): void {
	collectorsStore.reset();
	reportEventStore.reset();
	fightStore.reset();
	newsStore.reset();
	memorableMomentStore.reset();
	gameNoticeStore.reset();
	foundItemStore.reset();
	missionRewardsStore.announced();
	journeyStore.forgetNewcomer();
	guildFoundingDraft.forget();
	PushedAnnouncementStore.forgetAll();
}
