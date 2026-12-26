import { vi } from "vitest";
import {
	Player, Players
} from "../../../../src/core/database/game/models/Player";
import { withLockedPlayerAndMissions } from "../../../../src/core/utils/withLockedPlayerAndMissions";
import { runInFakeTransaction } from "../../FakeTransaction";
import { PlayerRowHarness } from "./PlayerRowFixture";

/**
 * Commands read the player again and nest their locks: each read sees the row of the harness, and a save is visible to
 * the locks nested in the same transaction. To call in a `beforeEach`, with `withLockedPlayerAndMissions` mocked
 */
export function serveCommandsFromRow(harness: PlayerRowHarness): void {
	const keepSaved = vi.mocked(Player.prototype.save).getMockImplementation()!;
	vi.mocked(Player.prototype.save).mockImplementation(function(this: Player) {
		harness.row = { ...this.get({ plain: true }) };
		return keepSaved.call(this);
	});
	vi.spyOn(Players, "getByKeycloakId").mockImplementation(() => Promise.resolve(harness.caller()));
	vi.mocked(withLockedPlayerAndMissions).mockImplementation((playerId, body) =>
		runInFakeTransaction(() => Player.withLocked(playerId, body)));
}
