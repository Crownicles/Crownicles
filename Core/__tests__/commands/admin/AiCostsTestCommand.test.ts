import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/bootstrap", () => ({ botConfig: { AI_MONTHLY_BUDGET: 5 } }));
vi.mock("../../../src/commands/admin/testCommands/Player/ClaimScoreTestCommand", () => ({ loadKeycloakConfig: vi.fn(() => ({})) }));

import { commandInfo } from "../../../src/commands/admin/testCommands/Infos/AiCostsTestCommand";
import {
	TestAiCall, TestAiCalls
} from "../../../src/core/testCommands/TestAiCall";
import Player from "../../../src/core/database/game/models/Player";
import { KeycloakUtils } from "../../../../Lib/src/keycloak/KeycloakUtils";
import { PacketContext } from "../../../../Lib/src/packets/CrowniclesPacket";

function call(keycloakId: string, model: string, costMicroDollars: number): TestAiCall {
	return {
		keycloakId, model, costMicroDollars
	} as TestAiCall;
}

describe("aicosts", () => {
	let getSince: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		vi.useFakeTimers({ now: new Date(2027, 0, 15, 12) });
		getSince = vi.spyOn(TestAiCalls, "getSince").mockResolvedValue([
			call("tester", "haiku", 10_000), call("banane-keycloak", "opus", 300_000), call("tester", "opus", 200_000)
		]);
		vi.spyOn(KeycloakUtils, "getUsersFromIds").mockResolvedValue({
			status: 200, isError: false, payload: { users: [null, { id: "tester", attributes: { gameUsername: ["Drapht"] } }] }
		} as never);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("tells the spendings of the month by tester and by model, the highest first", async () => {
		const result = await commandInfo.execute?.({ keycloakId: "tester" } as Player, [], [], {} as PacketContext);

		expect(getSince).toHaveBeenCalledWith(new Date(2027, 0, 1));
		expect(result?.split("\n")).toEqual([
			"**Votre budget** : 4.790 $ restants sur 5.000 $ ce mois-ci",
			"**Total du mois** : 0.510 $",
			"**Par testeur**",
			"- banane-k : 0.300 $ (1 appel)",
			"- Drapht : 0.210 $ (2 appels)",
			"**Par modèle**",
			"- opus : 0.500 $ (2 appels)",
			"- haiku : 0.010 $ (1 appel)"
		]);
	});
});
