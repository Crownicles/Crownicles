import { PlayerLevelUpRes } from "ws-packets/src/fromServer/character/PlayerLevelUpRes";
import { Badge } from "ws-packets/src/objects/Badge";
import { WebSocketClient } from "@/src/networking/WebSocketClient";
import { journeyStore } from "@/src/journey/JourneyStore";
import { levelUpStore } from "@/src/store/LevelUpStore";
import { memorableMomentStore } from "@/src/store/MemorableMomentStore";
import { resetPlayerStores } from "@/src/store/PlayerStores";

const PROGRESS = {
	owned: 1, total: 30
};
const BADGE = "someBadge" as Badge;

describe("what stays in memory when the player leaves", () => {
	it("lets the next player celebrate the same badge", () => {
		memorableMomentStore.announceBadges([BADGE], PROGRESS);
		resetPlayerStores();
		expect(memorableMomentStore.getSnapshot()).toBeNull();
		memorableMomentStore.announceBadges([BADGE], PROGRESS);
		expect(memorableMomentStore.getSnapshot()).toMatchObject({ badge: BADGE });
		resetPlayerStores();
	});

	it("drops an announcement still waiting, and the newcomer mark", () => {
		Reflect.get(WebSocketClient.getInstance(), "pushedPacketRegistry").dispatch(PlayerLevelUpRes.wireName, { self: true });
		journeyStore.markNewcomer();
		expect(levelUpStore.getSnapshot()).not.toBeNull();
		resetPlayerStores();
		expect(levelUpStore.getSnapshot()).toBeNull();
		expect(journeyStore.isNewcomer()).toBe(false);
	});
});
