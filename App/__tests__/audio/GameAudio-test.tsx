import {
	act, render
} from "@testing-library/react-native";
import {
	AppState, AppStateStatus
} from "react-native";
import { FightEnd } from "ws-packets/src/objects/Fight";
import { GameAudio } from "@/src/audio/GameAudio";
import { music } from "@/src/audio/Music";
import { Sounds } from "@/src/audio/Sounds";
import { useDeathShown } from "@/src/components/useDeathShown";
import { musicPreference } from "@/src/preferences/AudioPreference";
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
	introduction: null, status: null, logs: [], result: null, reward: null, monsterReward: null, error: null, visible: false, behindStory: false, waiting: false, playedSequence: 0, resumed: false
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
	const stop = jest.spyOn(music, "stop").mockImplementation(() => undefined);
	const play = jest.spyOn(Sounds, "play").mockImplementation(() => undefined);

	beforeEach(() => {
		want.mockClear();
		stop.mockClear();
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
		expect(stop).toHaveBeenCalled();

		play.mockClear();
		await render(<GameAudio />);
		expect(play).not.toHaveBeenCalledWith("defeat");
	});

	it("lets the music of a lost fight die away, and only stops it once the fight is closed", async () => {
		const logs = [blow(1, 0)];
		fighting({ logs });
		const { rerender } = await render(<GameAudio />);
		jest.mocked(useDeathShown).mockReturnValue(true);
		fighting({
			logs, playedSequence: 1, result: {} as FightEnd
		});
		await rerender(<GameAudio />);
		expect(want).toHaveBeenLastCalledWith(null);
		expect(stop).not.toHaveBeenCalled();

		jest.mocked(useFight).mockReturnValue(NO_FIGHT);
		await rerender(<GameAudio />);
		expect(stop).toHaveBeenCalled();
	});

	it("is heard at once when the player turns it on, and falls silent when they turn it off", async () => {
		const turnOn = jest.spyOn(music, "turnOn");
		await render(<GameAudio />);
		expect(turnOn).not.toHaveBeenCalled();

		await act(async () => musicPreference.set(false));
		expect(stop).toHaveBeenCalled();
		await act(async () => musicPreference.set(true));
		expect(turnOn).toHaveBeenCalledTimes(1);
		expect(want).toHaveBeenLastCalledWith("forest");
	});

	it("leaves with the app, and takes the visit up again on the way back", async () => {
		const pauseVisit = jest.spyOn(music, "pauseVisit");
		const resumeVisit = jest.spyOn(music, "resumeVisit");
		const listen = jest.spyOn(AppState, "addEventListener");
		await render(<GameAudio />);
		const change = (state: AppStateStatus): void => listen.mock.calls.forEach(([, listener]) => listener(state));

		await act(async () => change("background"));
		expect(pauseVisit).toHaveBeenCalledTimes(1);
		want.mockClear();
		await act(async () => change("active"));
		expect(resumeVisit).toHaveBeenCalledTimes(1);
		expect(want).toHaveBeenLastCalledWith("forest");
	});
});
