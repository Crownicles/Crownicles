import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import PetSellCommand from "../../../../src/commands/pet/PetSellCommand";
import { CommandUtils } from "../../../../src/core/utils/CommandUtils";
import { PetEntities } from "../../../../src/core/database/game/models/PetEntity";
import { Players } from "../../../../src/core/database/game/models/Player";
import { Guilds } from "../../../../src/core/database/game/models/Guild";
import { PetDataController } from "../../../../src/data/Pet";
import { PetUtils } from "../../../../src/core/utils/PetUtils";
import { BlockingUtils } from "../../../../src/core/utils/BlockingUtils";
import { BLOCKABLE_ACTIONS } from "../../../../../Lib/src/constants/AlterationBlockingConstants";
import { Effect } from "../../../../../Lib/src/types/Effect";
import { ReactionCollectorAcceptReaction } from "../../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { CommandPetSellAlreadyHavePetError } from "../../../../../Lib/src/packets/commands/CommandPetSellPacket";

type CollectCallback = (collector: unknown, reaction: unknown, keycloakId: string, response: unknown[]) => Promise<void>;

const captured: { collectCallback?: CollectCallback } = {};

vi.mock("../../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => (_target: unknown, _propertyKey: string, descriptor: PropertyDescriptor) => descriptor,
	CommandUtils: {
		DISALLOWED_EFFECTS: { NOT_STARTED_OR_DEAD: ["notStarted", "dead"] },
		checkEffects: vi.fn(),
		verifyWhereAllowed: vi.fn(() => true)
	}
}));
vi.mock("../../../../src/core/utils/ReactionsCollector", () => ({
	ReactionCollectorInstance: class {
		constructor(_collector: unknown, _context: unknown, _options: unknown, _endCallback: unknown, collectCallback: CollectCallback) {
			captured.collectCallback = collectCallback;
		}

		block(): this {
			return this;
		}

		build(): { collector: true } {
			return { collector: true };
		}
	}
}));
vi.mock("../../../../src/core/database/game/models/PetEntity", () => ({
	PetEntities: { getById: vi.fn() },
	PetEntity: { lockKey: vi.fn() }
}));
vi.mock("../../../../src/core/database/game/models/Player", () => ({
	default: { lockKey: vi.fn() },
	Players: { getOrRegister: vi.fn() }
}));
vi.mock("../../../../src/core/database/game/models/Guild", () => ({
	Guilds: { getById: vi.fn() },
	Guild: { lockKey: vi.fn() }
}));
vi.mock("../../../../src/data/Pet", () => ({
	PetDataController: { instance: { getById: vi.fn() } }
}));
vi.mock("../../../../src/core/utils/PetUtils", () => ({
	PetUtils: { isPetOnExpedition: vi.fn() }
}));
vi.mock("../../../../src/core/utils/BlockingUtils", () => ({
	BlockingUtils: {
		appendBlockedPacket: vi.fn(() => false),
		unblockPlayer: vi.fn()
	}
}));

const PRICE = 500;
const pet = {
	id: 10,
	typeId: 1,
	isFeisty: (): boolean => false,
	asOwnedPet: (): object => ({})
};
const seller = {
	id: 1,
	keycloakId: "seller",
	petId: 10,
	guildId: 3,
	reload: vi.fn()
};
const buyer = {
	id: 2,
	keycloakId: "buyer",
	guildId: null,
	mapLinkId: 1,
	petId: null,
	money: 10_000,
	effectId: Effect.NO_EFFECT.id
};

describe("The buyer of /petsell", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.mocked(PetEntities.getById).mockResolvedValue(pet as never);
		vi.mocked(PetUtils.isPetOnExpedition).mockResolvedValue(false);
		vi.mocked(Guilds.getById).mockResolvedValue({
			id: 3, name: "guild"
		} as never);
		vi.mocked(PetDataController.instance.getById).mockReturnValue({} as never);
		vi.mocked(Players.getOrRegister).mockResolvedValue(buyer as never);
		vi.mocked(BlockingUtils.appendBlockedPacket).mockReturnValue(false);
	});

	it("is refused when one of their alterations refuses a pet sale, nothing being sold", async () => {
		vi.mocked(CommandUtils.checkEffects).mockResolvedValue(false);
		await new PetSellCommand().execute([] as never, seller as never, {
			price: PRICE,
			askedPlayer: { keycloakId: buyer.keycloakId }
		} as never, {} as never);

		const response: unknown[] = [];
		await captured.collectCallback!({ end: vi.fn() }, new ReactionCollectorAcceptReaction(), buyer.keycloakId, response);

		expect(CommandUtils.checkEffects).toHaveBeenCalledWith(buyer, response, {
			action: BLOCKABLE_ACTIONS.PET_SALE,
			disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD
		});
		expect(CommandUtils.verifyWhereAllowed).not.toHaveBeenCalled();
	});

	it("goes on with the other checks when no alteration refuses", async () => {
		vi.mocked(CommandUtils.checkEffects).mockResolvedValue(true);
		vi.mocked(Players.getOrRegister).mockResolvedValue({
			...buyer,
			petId: 5
		} as never);
		await new PetSellCommand().execute([] as never, seller as never, {
			price: PRICE,
			askedPlayer: { keycloakId: buyer.keycloakId }
		} as never, {} as never);

		const response: unknown[] = [];
		await captured.collectCallback!({ end: vi.fn() }, new ReactionCollectorAcceptReaction(), buyer.keycloakId, response);

		expect(CommandUtils.verifyWhereAllowed).toHaveBeenCalled();
		expect(response.some(packet => packet instanceof CommandPetSellAlreadyHavePetError)).toBe(true);
	});
});
