import { soundsOfAction } from "@/src/audio/FightSounds";
import { FightLogRecord } from "@/src/store/FightStore";
import { FightLogEntry } from "ws-packets/src/objects/Fight";

function action(entry: Partial<FightLogEntry>): FightLogRecord {
	return {
		sequence: 1,
		entry: {
			fightId: "sounds", fighter: { isSelf: true }, fightActionId: "simpleAttack", status: "normal", ...entry
		}
	};
}

describe("sounds of a fight", () => {
	it("gives each gesture its own sound", () => {
		expect(soundsOfAction(action({}))).toEqual([
			{
				sound: "blade", volume: 1
			}
		]);
		expect(soundsOfAction(action({ fightActionId: "fireAttack" }))).toMatchObject([{ sound: "flame" }]);
		expect(soundsOfAction(action({ fightActionId: "protection" }))).toMatchObject([{ sound: "guard" }]);
	});

	it("only lets the air be heard on a miss", () => {
		expect(soundsOfAction(action({
			fightActionId: "canonAttack", status: "missed"
		}))).toMatchObject([{ sound: "miss" }]);
	});

	it("adds the weight of a critical blow to its gesture, and never doubles it", () => {
		expect(soundsOfAction(action({ status: "critical" })).map(({ sound }) => sound)).toEqual(["blade", "heavyBlow"]);
		expect(soundsOfAction(action({
			fightActionId: "earthquake", status: "critical"
		})).map(({ sound }) => sound)).toEqual(["heavyBlow"]);
	});

	it("keeps the states which come back every turn silent, and the pets low", () => {
		expect(soundsOfAction(action({
			fightActionId: "burned", status: "active"
		}))).toEqual([]);
		const [bite] = soundsOfAction(action({
			fightActionId: "bite",
			pet: {
				typeId: 1, nickname: "", rarity: 1, sex: "m", loveLevel: 1, force: 1, feedDelay: 1, iridescent: false
			}
		}));
		expect(bite.sound).toBe("jaws");
		expect(bite.volume).toBeLessThan(1);
	});
});
