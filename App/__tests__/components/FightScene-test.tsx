import {
	render, screen
} from "@testing-library/react-native";
import { FightLogEntry } from "ws-packets/src/objects/Fight";
import { FightScene } from "@/src/components/FightScene";
import { FightLogRecord } from "@/src/store/FightStore";

jest.mock("@/src/components/FightBubbles", () => ({ FightBubbles: (): null => null }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));

function blow(isSelf: boolean): FightLogRecord {
	return {
		sequence: 1,
		entry: {
			fightId: "scene", fighter: { isSelf }, fightActionId: "simpleAttack", status: "normal"
		} as FightLogEntry
	};
}

async function renderScene(records: FightLogRecord[], ownTurn = true, resumed = false): Promise<void> {
	await render(<FightScene records={records} resumed={resumed} landed playing={false} opponentName="Aster" ownTurn={ownTurn} opponentThinking={false} />);
}

describe("the hint about the long press", () => {
	it("is still there at the first turn of a player whose opponent struck first", async () => {
		await renderScene([blow(false)]);
		expect(screen.getByText("app:battle.detailsHint")).toBeTruthy();
	});

	it("leaves once the player has played, or while the opponent does", async () => {
		await renderScene([blow(true), blow(false)]);
		expect(screen.queryByText("app:battle.detailsHint")).toBeNull();
		await renderScene([blow(false)], false);
		expect(screen.queryByText("app:battle.detailsHint")).toBeNull();
	});
});

describe("a fight taken up on its way", () => {
	it("never says it begins, before the first blow is told again", async () => {
		await renderScene([], false, true);
		expect(screen.getByText("app:battle.resumed")).toBeTruthy();
		expect(screen.queryByText("app:battle.opening")).toBeNull();
		await renderScene([], true, true);
		expect(screen.getByText("app:battle.ready")).toBeTruthy();
	});
});
