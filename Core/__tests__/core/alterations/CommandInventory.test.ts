import {
	afterAll, beforeAll, describe, expect, it, vi
} from "vitest";
import { Effect } from "../../../../Lib/src/types/Effect";
import { ALTERATION_SLOTS } from "../../../../Lib/src/constants/AlterationConstants";
import {
	AlterationRequirement, findBlockingAlteration
} from "../../../src/core/alterations/AlterationBlocking";
import {
	buildPlayer, PlayerValues
} from "../database/models/PlayerRowFixture";

/**
 * The requirements every command declares, by the name of its packet
 */
const declared = vi.hoisted(() => new Map<string, AlterationRequirement>());

vi.mock("../../../src/core/utils/CommandUtils", async () => {
	const { Effect: MockedEffect } = await import("../../../../Lib/src/types/Effect");
	return {
		commandRequires: (packet: { name: string }, requirements: AlterationRequirement) => {
			declared.set(packet.name, requirements);
			return (_target: unknown, _property: string, descriptor: PropertyDescriptor): PropertyDescriptor => descriptor;
		},
		CommandUtils: {
			DISALLOWED_EFFECTS: {
				DEAD: [MockedEffect.DEAD],
				NOT_STARTED: [MockedEffect.NOT_STARTED],
				NOT_STARTED_OR_DEAD: [MockedEffect.NOT_STARTED, MockedEffect.DEAD]
			},
			WHERE: {
				EVERYWHERE: [],
				ALL_PVE_AND_BOAT: []
			}
		}
	};
});

const COMMAND_MODULES = import.meta.glob([
	"../../../src/commands/{guild,mission,pet,player}/*.ts",
	"../../../src/commands/admin/TestCommand.ts"
]);

// A command listening to its packet without requirement (the help) is never refused: loading it registers nothing here
vi.mock("../../../src/core/packetHandlers/PacketHandler", () => ({
	packetHandler: () => (_target: unknown, _property: string, descriptor: PropertyDescriptor): PropertyDescriptor => descriptor
}));

const NOW = Date.UTC(2026, 10, 21, 12);
const HOUR_MS = 60 * 60 * 1000;

function playerWith(alteration: Effect): ReturnType<typeof buildPlayer> {
	const values: PlayerValues = alteration.slot === ALTERATION_SLOTS.AFFECTION
		? {
			affectionId: alteration.id,
			affectionStartDate: new Date(NOW - HOUR_MS),
			affectionEndDate: new Date(NOW + HOUR_MS),
			affectionLastsUntilTrigger: false
		}
		: {
			effectId: alteration.id,
			effectDuration: 120,
			effectEndDate: new Date(NOW + HOUR_MS)
		};
	return buildPlayer(values);
}

function refuses(packetName: string, alteration: Effect): boolean {
	const requirement = declared.get(packetName);
	if (!requirement) {
		throw new Error(`${packetName} declares no requirement`);
	}
	return findBlockingAlteration(playerWith(alteration), requirement, new Date(NOW)) !== null;
}

type Row = [packetName: string, asleep: boolean, jailed: boolean, busy: boolean];

/**
 * « Ce que chaque altération permet » (#5194): every command, refused or not while asleep, jailed and busy (occupied,
 * working, fished, sore feet)
 */
const INVENTORY: Row[] = [
	["CommandProfilePacketReq", false, false, false],
	["CommandPlayerSearchPacketReq", false, false, false],
	["CommandTopPacketReq", false, false, false],
	["CommandInventoryPacketReq", false, false, false],
	["CommandSkyObservePacketReq", true, true, false],
	["CommandMapPacketReq", false, false, false],
	["CommandMissionsPacketReq", false, false, false],
	["CommandPetPacketReq", false, false, false],
	["CommandGuildPacketReq", false, false, false],
	["CommandGuildShelterPacketReq", false, false, false],
	["CommandGuildStoragePacketReq", false, false, false],
	["CommandFightHistoryPacketReq", false, false, false],
	["CommandClassesInfoPacketReq", false, false, false],
	["CommandRarityPacketReq", false, false, false],
	["CommandBlessingPacketReq", false, false, false],
	["CommandUpdatePacketReq", false, false, false],
	["CommandPingPacketReq", false, false, false],
	["CommandDefensePacketReq", false, false, false],
	["CommandPetNickPacketReq", false, false, false],
	["CommandLeagueRewardPacketReq", false, false, false],
	["CommandPetExpeditionResolvePacketReq", false, false, false],
	["CommandPetExpeditionPacketReq", false, false, false],
	["CommandGardenPacketReq", false, false, false],
	["CommandGardenInfoReq", false, false, false],
	["CommandAdventureHistoryReq", false, false, false],
	["CommandFightResumeReq", false, false, false],
	["CommandLeagueInfoReq", false, false, false],
	["CommandGuildRecruitmentListPacketReq", false, false, false],
	["CommandReportViewReq", false, false, false],
	["CommandReportPacketReq", false, false, false],
	["CommandReportUseTokensPacketReq", false, false, false],
	["CommandReportReinforceSailPacketReq", false, false, false],
	["CommandReportWakeUpPacketReq", false, false, false],
	["CommandReportSetOffPacketReq", false, false, false],
	["CommandRespawnPacketReq", false, false, false],
	["CommandTestPacketReq", false, false, false],
	["CommandGuildInvitePacketReq", true, false, false],
	["CommandGuildKickPacketReq", true, false, false],
	["CommandGuildElderPacketReq", true, false, false],
	["CommandGuildElderRemovePacketReq", true, false, false],
	["CommandGuildDescriptionPacketReq", true, false, false],
	["CommandGuildLeavePacketReq", true, false, false],
	["CommandGuildDailyPacketReq", true, false, false],
	["CommandGuildRecruitmentPacketReq", true, false, false],
	["CommandGuildJoinPacketReq", true, false, false],
	["CommandGardenActionReq", true, true, false],
	["CommandDrinkPacketReq", true, true, false],
	["CommandEquipPacketReq", true, true, false],
	["CommandSellPacketReq", true, true, false],
	["CommandDailyBonusPacketReq", true, true, false],
	["CommandPetFeedPacketReq", true, true, false],
	["CommandPetTransferPacketReq", true, true, false],
	["CommandPetCaressPacketReq", true, true, false],
	["CommandPetFreePacketReq", true, true, false],
	["CommandGuildCreatePacketReq", true, true, false],
	["CommandPetSellPacketReq", true, true, true],
	["CommandClassesPacketReq", true, true, true],
	["CommandUnlockPacketReq", true, true, true],
	["CommandFightPacketReq", true, true, true],
	["CommandFriendlyFightPacketReq", true, true, true],
	["CommandJoinBoatPacketReq", true, true, true],
	["CommandReportCityActionReq", true, true, true]
];

/**
 * The thematic blocks of the affections: the commands each affection refuses, every other one passes
 */
const AFFECTION_BLOCKS: [Effect, string[]][] = [
	[Effect.SCARED, ["CommandFightPacketReq", "CommandJoinBoatPacketReq"]],
	[Effect.LOST, ["CommandJoinBoatPacketReq"]],
	[Effect.DRUNK, ["CommandClassesPacketReq", "CommandPetSellPacketReq", "CommandGuildCreatePacketReq"]],
	[Effect.HURT, []],
	[Effect.INJURED, []],
	[Effect.SICK, []],
	[Effect.STARVING, []],
	[Effect.BURNING, []],
	[Effect.FREEZING, []],
	[Effect.CONFOUNDED, []]
];

/**
 * The commands a dead player can use, unchanged by the rework: everything else waits for /respawn
 */
const ALLOWED_WHILE_DEAD = [
	"CommandProfilePacketReq",
	"CommandTopPacketReq",
	"CommandBlessingPacketReq",
	"CommandRespawnPacketReq",
	"CommandRarityPacketReq",
	"CommandUpdatePacketReq",
	"CommandPingPacketReq",
	"CommandTestPacketReq",
	"CommandAdventureHistoryReq",
	"CommandFightResumeReq",
	"CommandLeagueInfoReq",
	"CommandPlayerSearchPacketReq"
];

const BUSY = [
	Effect.OCCUPIED,
	Effect.WORKING,
	Effect.FISHED,
	Effect.FEET_HURT
];

describe("What each command allows during each alteration", () => {
	beforeAll(async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		for (const load of Object.values(COMMAND_MODULES)) {
			await load();
		}
	}, 120_000);

	afterAll(() => {
		vi.useRealTimers();
	});

	it("covers every command", () => {
		expect([...declared.keys()].sort()).toEqual(INVENTORY.map(([packetName]) => packetName).sort());
	});

	it.each(INVENTORY)("%s: asleep %s, jailed %s, busy %s", (packetName, asleep, jailed, busy) => {
		expect(refuses(packetName, Effect.SLEEPING)).toBe(asleep);
		expect(refuses(packetName, Effect.JAILED)).toBe(jailed);
		for (const activity of BUSY) {
			expect(refuses(packetName, activity)).toBe(busy);
		}
	});

	it.each(AFFECTION_BLOCKS)("%s refuses only its thematic commands", (affection, refused) => {
		expect(INVENTORY.map(([packetName]) => packetName).filter(packetName => refuses(packetName, affection)).sort()).toEqual([...refused].sort());
	});

	it("keeps death as it was: only consulting and /respawn", () => {
		expect(INVENTORY.map(([packetName]) => packetName).filter(packetName => !refuses(packetName, Effect.DEAD)).sort()).toEqual([...ALLOWED_WHILE_DEAD].sort());
	});

	it.each(["CommandLeagueRewardPacketReq", "CommandDefensePacketReq"])("lets %s through every alteration but death", packetName => {
		const alterations = [...Effect.getAll()].filter(effect => effect.slot !== ALTERATION_SLOTS.STATE);
		expect(alterations.filter(alteration => refuses(packetName, alteration))).toEqual([]);
		expect(refuses(packetName, Effect.DEAD)).toBe(true);
	});
});
