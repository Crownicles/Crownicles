import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import {
	Player, Players
} from "../../../src/core/database/game/models/Player";
import {
	PlayerMissionsInfo, PlayerMissionsInfos
} from "../../../src/core/database/game/models/PlayerMissionsInfo";
import { withLockedPlayerAndMissions } from "../../../src/core/utils/withLockedPlayerAndMissions";
import {
	deliverRoyalLetter, dueRoyalLetter
} from "../../../src/core/onboarding/RoyalMail";
import { OnboardingConstants } from "../../../../Lib/src/constants/OnboardingConstants";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { RoyalLetterPacket } from "../../../../Lib/src/packets/events/RoyalLetterPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";

vi.mock("../../../src/core/database/game/models/PlayerMissionsInfo", () => ({
	PlayerMissionsInfos: { getOfPlayer: vi.fn() }
}));
vi.mock("../../../src/core/utils/withLockedPlayerAndMissions", () => ({
	withLockedPlayerAndMissions: vi.fn(() => Promise.resolve(null))
}));

const NOW = new Date(2026, 8, 27, 18);
const HOUR_MS = 3_600_000;
const { DELAYS_HOURS } = OnboardingConstants.ROYAL_MAIL;

function hoursBeforeNow(hours: number): Date {
	return new Date(NOW.valueOf() - hours * HOUR_MS);
}

function mail(royalLettersReceived: number, lastRoyalLetterAt: Date | null): PlayerMissionsInfo {
	return {
		royalLettersReceived, lastRoyalLetterAt
	} as PlayerMissionsInfo;
}

async function reportWith(info: PlayerMissionsInfo): Promise<CrowniclesPacket[]> {
	vi.mocked(PlayerMissionsInfos.getOfPlayer).mockResolvedValue(info);
	const response: CrowniclesPacket[] = [];
	await deliverRoyalLetter({ id: 1 } as Player, response, NOW);
	return response;
}

describe("royal mail on each report", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("leaves a player who read the whole week alone, without locking them", async () => {
		expect(await reportWith(mail(OnboardingConstants.ROYAL_MAIL.LETTERS, hoursBeforeNow(48)))).toEqual([]);
		expect(await reportWith(mail(OnboardingConstants.ROYAL_MAIL.LETTERS, null))).toEqual([]);
		expect(withLockedPlayerAndMissions).not.toHaveBeenCalled();
	});

	it("does not lock a newcomer again before the next letter's delay has passed", async () => {
		expect(await reportWith(mail(2, hoursBeforeNow(DELAYS_HOURS[2] - 1)))).toEqual([]);
		expect(withLockedPlayerAndMissions).not.toHaveBeenCalled();
	});

	it("locks the newcomer when the first report starts the count or a letter's delay has passed", async () => {
		await reportWith(mail(0, null));
		await reportWith(mail(2, hoursBeforeNow(DELAYS_HOURS[2])));
		expect(withLockedPlayerAndMissions).toHaveBeenCalledTimes(2);
	});

	it("writes the first letters within hours, then waits longer between the later ones", () => {
		expect(DELAYS_HOURS).toHaveLength(OnboardingConstants.ROYAL_MAIL.LETTERS);
		expect(DELAYS_HOURS[0]).toBeLessThanOrEqual(1);
		DELAYS_HOURS.slice(1).forEach((delay, index) => expect(delay).toBeGreaterThanOrEqual(DELAYS_HOURS[index]));
		expect(dueRoyalLetter(mail(0, hoursBeforeNow(DELAYS_HOURS[0])), NOW)).toBe(1);
		expect(dueRoyalLetter(mail(3, hoursBeforeNow(DELAYS_HOURS[1])), NOW)).toBeNull();
	});
});

describe("royal letter delivered by a report", () => {
	const { ROYAL_MAIL } = OnboardingConstants;
	const giftPacket = { name: "gift" } as unknown as CrowniclesPacket;

	type LockedPlayerDouble = {
		id: number;
		keycloakId: string;
		tokens: number;
		addTokensAndGetActualGain: ReturnType<typeof vi.fn>;
		addMoney: ReturnType<typeof vi.fn>;
	};

	type MailDouble = PlayerMissionsInfo & {
		reload: ReturnType<typeof vi.fn>;
		save: ReturnType<typeof vi.fn>;
		addGems: ReturnType<typeof vi.fn>;
	};

	let lockedPlayer: LockedPlayerDouble;

	function mailDouble(royalLettersReceived: number, lastRoyalLetterAt: Date | null): MailDouble {
		return {
			royalLettersReceived,
			lastRoyalLetterAt,
			reload: vi.fn().mockResolvedValue(undefined),
			save: vi.fn().mockResolvedValue(undefined),
			addGems: vi.fn().mockResolvedValue(undefined)
		} as unknown as MailDouble;
	}

	async function deliver(info: MailDouble): Promise<{ player: Player; response: CrowniclesPacket[] }> {
		vi.mocked(PlayerMissionsInfos.getOfPlayer).mockResolvedValue(info);
		const player = {
			id: 1, keycloakId: "newcomer", tokens: 0
		} as Player;
		const response: CrowniclesPacket[] = [];
		await deliverRoyalLetter(player, response, NOW);
		return {
			player, response
		};
	}

	function letterOf(response: CrowniclesPacket[]): RoyalLetterPacket | undefined {
		return response.find(packet => packet instanceof RoyalLetterPacket) as RoyalLetterPacket | undefined;
	}

	beforeEach(() => {
		vi.clearAllMocks();
		lockedPlayer = {
			id: 1,
			keycloakId: "newcomer",
			tokens: 0,
			addTokensAndGetActualGain: vi.fn((parameters: { response: CrowniclesPacket[] }) => {
				parameters.response.push(giftPacket);
				lockedPlayer.tokens += 12;
				return Promise.resolve(12);
			}),
			addMoney: vi.fn().mockResolvedValue(undefined)
		};
		vi.mocked(withLockedPlayerAndMissions).mockImplementation((_playerId, body) => body(lockedPlayer as unknown as Player) as never);
		vi.spyOn(Players, "getRankById").mockResolvedValue(12);
		vi.spyOn(Players, "getNbPlayersHaveStartedTheAdventure").mockResolvedValue(340);
	});

	it("only starts the count on the first report of a newcomer", async () => {
		const info = mailDouble(0, null);
		const { response } = await deliver(info);

		expect(info.lastRoyalLetterAt).toEqual(NOW);
		expect(info.save).toHaveBeenCalledOnce();
		expect(lockedPlayer.addTokensAndGetActualGain).not.toHaveBeenCalled();
		expect(response).toEqual([]);
	});

	it("credits the gifts of a due letter, records it and tells its place to the player", async () => {
		const info = mailDouble(2, hoursBeforeNow(DELAYS_HOURS[2]));
		const {
			player, response
		} = await deliver(info);

		expect(lockedPlayer.addTokensAndGetActualGain).toHaveBeenCalledWith(expect.objectContaining({
			amount: ROYAL_MAIL.TOKENS, reason: NumberChangeReason.ROYAL_MAIL
		}));
		expect(lockedPlayer.addMoney).toHaveBeenCalledWith(expect.objectContaining({
			amount: ROYAL_MAIL.MONEY, reason: NumberChangeReason.ROYAL_MAIL, ignoreBlessing: true
		}));
		expect(info.addGems).not.toHaveBeenCalled();
		expect(info.royalLettersReceived).toBe(3);
		expect(info.lastRoyalLetterAt).toEqual(NOW);
		expect(info.save).toHaveBeenCalledOnce();
		expect(player.tokens).toBe(12);
		expect(response[0]).toBe(giftPacket);
		expect(letterOf(response)).toMatchObject({
			keycloakId: "newcomer",
			letter: 3,
			letters: ROYAL_MAIL.LETTERS,
			tokens: 12,
			money: ROYAL_MAIL.MONEY,
			gems: 0,
			rank: 12,
			rankedPlayers: 340
		});
	});

	it("adds gems to the last letter of the week", async () => {
		const info = mailDouble(ROYAL_MAIL.LETTERS - 1, hoursBeforeNow(DELAYS_HOURS[ROYAL_MAIL.LETTERS - 1]));
		const { response } = await deliver(info);

		expect(info.addGems).toHaveBeenCalledWith(ROYAL_MAIL.FINAL_GEMS, "newcomer", NumberChangeReason.ROYAL_MAIL);
		expect(letterOf(response)).toMatchObject({
			letter: ROYAL_MAIL.LETTERS, gems: ROYAL_MAIL.FINAL_GEMS
		});
	});

	it("leaves out the place of an unranked player", async () => {
		vi.spyOn(Players, "getRankById").mockResolvedValue(341);
		const { response } = await deliver(mailDouble(0, hoursBeforeNow(DELAYS_HOURS[0])));

		expect(letterOf(response)?.rank).toBeUndefined();
		expect(letterOf(response)?.rankedPlayers).toBeUndefined();
	});

	it("still delivers the letter when the ranking cannot be read", async () => {
		vi.spyOn(Players, "getRankById").mockRejectedValue(new Error("ranking unavailable"));
		const warn = vi.spyOn(CrowniclesLogger, "warn").mockImplementation(() => undefined);
		const { response } = await deliver(mailDouble(0, hoursBeforeNow(DELAYS_HOURS[0])));

		expect(letterOf(response)).toMatchObject({ letter: 1 });
		expect(letterOf(response)?.rank).toBeUndefined();
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("ranking unavailable"));
	});

	it("sends nothing when the letter was delivered meanwhile by another report", async () => {
		vi.mocked(PlayerMissionsInfos.getOfPlayer)
			.mockResolvedValueOnce(mailDouble(0, hoursBeforeNow(DELAYS_HOURS[0])))
			.mockResolvedValueOnce(mailDouble(1, NOW));
		const response: CrowniclesPacket[] = [];
		await deliverRoyalLetter({ id: 1 } as Player, response, NOW);

		expect(lockedPlayer.addTokensAndGetActualGain).not.toHaveBeenCalled();
		expect(response).toEqual([]);
	});
});
