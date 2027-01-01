import {
	render, screen
} from "@testing-library/react-native";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import { PlayerUtilityCollector } from "@/src/collectors/PlayerUtilityCollector";

jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string, options?: { count?: number }): string => options?.count === undefined ? key : `${key} ${options.count}` } }));

async function askForBoat(guaranteedScore?: number): Promise<void> {
	const collector = Object.assign(new ReactionCollectorCreation(), {
		id: "boat",
		endTime: Date.now() + 60_000,
		data: {
			type: "joinBoat",
			data: {
				price: 0,
				energy: {
					current: 10, max: 10
				},
				...guaranteedScore === undefined ? {} : { guaranteedScore }
			}
		},
		reactions: []
	});
	await render(<PlayerUtilityCollector collector={collector} onChoose={jest.fn()} submitting={false} />);
}

describe("the trip left for the boat", () => {
	it("tells the points it is sure to earn", async () => {
		await askForBoat(46);
		expect(screen.getByText("app:utilities.boatKeepsScore 46")).toBeTruthy();
	});
	it.each([undefined, 0])("promises nothing when the server says %s", async guaranteedScore => {
		await askForBoat(guaranteedScore);
		expect(screen.getByText("app:utilities.boatLeavesTrip")).toBeTruthy();
	});
});
