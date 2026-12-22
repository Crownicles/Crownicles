import {
	fireEvent, render, screen, waitFor
} from "@testing-library/react-native";
import { DeathScreen } from "@/src/components/DeathScreen";
import { PlayerUtilityCollector } from "@/src/collectors/PlayerUtilityCollector";
import { GameClient } from "@/src/networking/GameClient";
import { RespawnReq } from "ws-packets/src/fromClient/PlayerUtilityReq";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";

const mockReact = jest.fn();
let mockOpenCollectors: ReactionCollectorCreation[] = [];

jest.mock("expo-router", () => ({ useFocusEffect: jest.fn() }));
jest.mock("@/src/networking/GameClient", () => ({ GameClient: { request: jest.fn() } }));
jest.mock("@/src/collectors/CollectorsContext", () => ({ useCollectors: () => ({
	track: jest.fn(), open: mockOpenCollectors, react: mockReact, isAnswerPending: (): boolean => false
}) }));
jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));
jest.mock("@/src/store/useReducedMotion", () => ({ useReducedMotion: (): boolean => true }));

/** A bill the money carried does not cover, whose rest is owed at the notary. */
function respawnTerms(): ReactionCollectorCreation {
	return Object.assign(new ReactionCollectorCreation(), {
		id: "respawn",
		endTime: Date.now() + 60_000,
		data: {
			type: "respawn",
			data: {
				health: 40, maxHealth: 120, fullRecoveryAt: Date.now() + 3_600_000, lostScore: 97, repairBill: 300, paidMoney: 120, debtAdded: 180, debtErased: 0, debt: 180
			}
		},
		reactions: [
			{
				type: "refuse", data: {}
			},
			{
				type: "accept", data: {}
			}
		]
	});
}

describe("player utilities", () => {
	beforeEach(() => {
		jest.clearAllMocks();
		mockOpenCollectors = [];
	});
	it("tells the dead player what resting gives before asking what coming back costs", async () => {
		await render(<DeathScreen />);
		expect(screen.getByText("error:effects.dead.self")).toBeTruthy();
		expect(screen.getByText("app:death.rest")).toBeTruthy();
		expect(screen.getByText("app:death.cost")).toBeTruthy();
		expect(GameClient.request).not.toHaveBeenCalled();
	});
	it("asks Core for the terms of the return", async () => {
		jest.mocked(GameClient.request).mockResolvedValue({
			kind: "alternative", packetName: "PlayerUtilityRes", packet: {}
		});
		await render(<DeathScreen />);
		await fireEvent.press(screen.getByText("app:death.seeTerms"));
		await waitFor(() => expect(GameClient.request).toHaveBeenCalled());
		expect(jest.mocked(GameClient.request).mock.calls[0][0]).toBeInstanceOf(RespawnReq);
	});
	it("shows only the charges that apply, and answers with the reaction the player chose", async () => {
		mockOpenCollectors = [respawnTerms()];
		await render(<DeathScreen />);
		expect(screen.getByText("40 / 120")).toBeTruthy();
		expect(screen.getByText("app:death.terms.repairBill")).toBeTruthy();
		expect(screen.queryByText("app:death.terms.debtErased")).toBeNull();

		// The whole debt comes from this bill: a second line with the same amount would read as another one.
		expect(screen.getByText("app:death.terms.debtAdded")).toBeTruthy();
		expect(screen.queryByText("app:death.terms.debt")).toBeNull();
		expect(screen.getByText("commands:respawn.confirm.frozen")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:death.terms.accept"));
		expect(mockReact).toHaveBeenCalledWith("respawn", 1);
	});
	it("lets the player rest some more", async () => {
		mockOpenCollectors = [respawnTerms()];
		await render(<DeathScreen />);
		await fireEvent.press(screen.getByText("commands:respawn.confirm.refuse"));
		expect(mockReact).toHaveBeenCalledWith("respawn", 0);
	});
	it("presents the public prisoner and keeps the original refusal index", async () => {
		const collector = Object.assign(new ReactionCollectorCreation(), {
			id: "bail",
			endTime: Date.now() + 60_000,
			data: {
				type: "unlockPlayer",
				data: {
					price: 321, playerName: "Aster"
				}
			},
			reactions: [
				{
					type: "unknown", data: { serverType: "future" }
				},
				{
					type: "accept", data: {}
				},
				{
					type: "refuse", data: {}
				}
			]
		});
		const choose = jest.fn();
		await render(<PlayerUtilityCollector collector={collector} onChoose={choose} submitting={false} />);
		expect(screen.getByText("Aster")).toBeTruthy();
		await fireEvent.press(screen.getByText("app:collector.refuse"));
		expect(choose).toHaveBeenCalledWith(2);
	});
});
