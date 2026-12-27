import {
	render, screen
} from "@testing-library/react-native";
import { FightLogEntry } from "ws-packets/src/objects/Fight";
import {
	FightScene, needsOneLineEvents
} from "@/src/components/FightScene";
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

async function renderScene(records: FightLogRecord[], ownTurn = true): Promise<void> {
	await render(<FightScene records={records} landed playing={false} opponentName="Aster" ownTurn={ownTurn} opponentThinking={false} />);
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

describe("the room of an exchange", () => {
	it("holds each event on one line once they no longer fit, however tall the scene is", () => {
		const exchange = [
			blow(true),
			blow(false),
			blow(false),
			blow(false)
		].map((record, index) => ({
			...record, sequence: index + 1
		}));
		expect(needsOneLineEvents(exchange, 140)).toBe(true);
		expect(needsOneLineEvents(exchange, 210)).toBe(false);
		expect(needsOneLineEvents(exchange.slice(0, 2), 140)).toBe(false);
		expect(needsOneLineEvents([], 100)).toBe(true);
	});
});
