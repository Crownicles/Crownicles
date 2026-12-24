import { render } from "@testing-library/react-native";
import { FightEnd } from "ws-packets/src/objects/Fight";
import { GameAudio } from "@/src/audio/GameAudio";
import { music } from "@/src/audio/Music";
import { Sounds } from "@/src/audio/Sounds";
import { useDeathShown } from "@/src/components/useDeathShown";
import {
	FightLogRecord, FightSnapshot, useFight
} from "@/src/store/FightStore";

jest.mock("@/src/components/useDeathShown", () => ({ useDeathShown: jest.fn(() => false) }));
jest.mock("@/src/store/FightStore", () => ({ useFight: jest.fn() }));
jest.mock("@/src/store/usePlayerProfile", () => ({ usePlayerProfile: (): object => ({
	status: "ready", data: { mapTypeId: "fo" }
}) }));
jest.mock("@/src/store/useReportActions", () => ({ useReportView: (): object => ({
	status: "ready", data: {}
}) }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));

const NO_FIGHT: FightSnapshot = {
	introduction: null, status: null, logs: [], result: null, reward: null, monsterReward: null, error: null, visible: false, waiting: false, playedSequence: 0
};

/** A blow which leaves the fighter across with that much energy. */
function blow(sequence: number, powerLeft: number): FightLogRecord {
	const status = (power: number): NonNullable<FightLogRecord["before"]> => {
		const fighter = (isSelf: boolean, energy: number): NonNullable<FightLogRecord["before"]>["activeFighter"] => ({
			isSelf,
			stats: {
				power: energy, maxEnergy: 100, attack: 1, defense: 1, speed: 1, breath: 1, maxBreath: 1, breathRegen: 1
			}
		});
		return {
			fightId: "audio", numberOfTurn: 1, maxNumberOfTurn: 26, activeFighter: fighter(true, 50), defendingFighter: fighter(false, power)
		};
	};
	return {
		sequence,
		before: status(60),
		after: status(powerLeft),
		entry: {
			fightId: "audio", fighter: { isSelf: true }, fightActionId: "simpleAttack", status: "normal"
		}
	};
}

function fighting(fight: Partial<FightSnapshot>): void {
	jest.mocked(useFight).mockReturnValue({
		...NO_FIGHT, visible: true, ...fight
	});
}

describe("what is heard along the game", () => {
	const want = jest.spyOn(music, "want").mockImplementation(() => undefined);
	const play = jest.spyOn(Sounds, "play").mockImplementation(() => undefined);

	beforeEach(() => {
		want.mockClear();
		play.mockClear();
		jest.mocked(useFight).mockReturnValue(NO_FIGHT);
		jest.mocked(useDeathShown).mockReturnValue(false);
	});

	it("calls the fight with the drums, lets its music go with the last blow, and asks for the place under the result", async () => {
		const { rerender } = await render(<GameAudio />);
		expect(want).toHaveBeenLastCalledWith("forest");

		fighting({ logs: [blow(1, 40)] });
		await rerender(<GameAudio />);
		expect(play).toHaveBeenCalledWith("rally");
		expect(want).toHaveBeenLastCalledWith("fight");

		const logs = [blow(1, 40), blow(2, 0)];
		fighting({
			logs, playedSequence: 1
		});
		await rerender(<GameAudio />);
		expect(want).toHaveBeenLastCalledWith(null);

		fighting({
			logs, playedSequence: 2, result: {} as FightEnd
		});
		await rerender(<GameAudio />);
		expect(want).toHaveBeenLastCalledWith("forest");
	});

	it("falls silent on a death it has seen come, and says nothing of an old one", async () => {
		const { rerender } = await render(<GameAudio />);
		jest.mocked(useDeathShown).mockReturnValue(true);
		await rerender(<GameAudio />);
		expect(play).toHaveBeenCalledWith("defeat");
		expect(want).toHaveBeenLastCalledWith(null);

		play.mockClear();
		await render(<GameAudio />);
		expect(play).not.toHaveBeenCalledWith("defeat");
	});
});
