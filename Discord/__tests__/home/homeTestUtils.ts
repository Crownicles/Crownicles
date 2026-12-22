/**
 * Shared test utilities for home feature handler tests.
 * Provides mock factories for HomeFeatureHandlerContext, Discord interactions,
 * and CrowniclesNestedMenus.
 */
import { vi } from "vitest";
import { HomeFeatureHandlerContext } from "../../src/commands/player/report/home/HomeMenuTypes";
import { GardenEarthQuality } from "../../../Lib/src/types/GardenEarthQuality";
import { GardenAccessMode } from "../../../Lib/src/types/GardenAccessMode";
import { LANGUAGE } from "../../../Lib/src/Language";
import type { CrowniclesNestedMenu } from "../../src/messages/CrowniclesNestedMenus";
import { checkMessageComponents } from "../mocks/DiscordComponentLimits";

/**
 * Create a mock Discord User object
 */
export function createMockUser(id = "test-user-123"): HomeFeatureHandlerContext["user"] {
	return {
		id,
		displayAvatarURL: vi.fn().mockReturnValue("https://cdn.discordapp.com/avatars/test.png")
	} as unknown as HomeFeatureHandlerContext["user"];
}

/**
 * Create a mock ComponentInteraction (button or select menu)
 */
export function createMockComponentInteraction(customId = "test", userId = "test-user-123"): {
	customId: string;
	user: { id: string };
	deferUpdate: ReturnType<typeof vi.fn>;
	deferReply: ReturnType<typeof vi.fn>;
	isButton: ReturnType<typeof vi.fn>;
	isStringSelectMenu: ReturnType<typeof vi.fn>;
	values: string[];
} {
	return {
		customId,
		user: { id: userId },
		deferUpdate: vi.fn().mockResolvedValue(undefined),
		deferReply: vi.fn().mockResolvedValue(undefined),
		isButton: vi.fn().mockReturnValue(true),
		isStringSelectMenu: vi.fn().mockReturnValue(false),
		values: []
	};
}

/**
 * Create a mock CrowniclesNestedMenus
 */
export function createMockNestedMenus(): {
	changeMenu: ReturnType<typeof vi.fn>;
	changeToMainMenu: ReturnType<typeof vi.fn>;
	registerMenu: ReturnType<typeof vi.fn>;
	stopCurrentCollector: ReturnType<typeof vi.fn>;
} {
	const menus = new Map<string, CrowniclesNestedMenu>();
	return {
		changeMenu: vi.fn((id: string) => {
			const menu = menus.get(id);
			if (menu && "containers" in menu) {
				checkMessageComponents(id, { components: menu.containers });
			}
			return Promise.resolve();
		}),
		changeToMainMenu: vi.fn().mockResolvedValue(undefined),
		registerMenu: vi.fn((id: string, menu: CrowniclesNestedMenu) => {
			menus.set(id, menu);
		}),
		stopCurrentCollector: vi.fn().mockResolvedValue(undefined)
	};
}

/**
 * Create a mock ReactionCollectorCreationPacket
 */
export function createMockPacket(reactions: { type: string }[] = []): HomeFeatureHandlerContext["packet"] {
	return {
		reactions,
		data: {
			data: {}
		}
	} as unknown as HomeFeatureHandlerContext["packet"];
}

/**
 * Create a mock PacketContext
 */
export function createMockContext(): HomeFeatureHandlerContext["context"] {
	return {
		keycloakId: "test-keycloak-id",
		discord: {
			interaction: "test-interaction-id"
		}
	} as unknown as HomeFeatureHandlerContext["context"];
}

/**
 * Default garden data for tests
 */
type GardenDataOverrides = Partial<{
	plots: {
		slot: number;
		plantId: number;
		growthProgress: number;
		isReady: boolean;
		readyAtTimestamp: number;
	}[];
	plantStorage: { plantId: number; quantity: number; maxCapacity: number }[];
	hasSeed: boolean;
	seedPlantId: number;
	totalPlots: number;
	accessMode: GardenAccessMode;
	wateringAvailableAt: number | null;
	eligibility: {
		canHarvest: boolean;
		canPlantSeed: boolean;
		canWaterGarden: boolean;
		canCompost: boolean;
	};
}>;

const DEFAULT_GARDEN_DATA = {
	plots: [
		{
			slot: 0, plantId: 1, growthProgress: 1, isReady: true, readyAtTimestamp: 0
		},
		{
			slot: 1, plantId: 0, growthProgress: 0, isReady: false, readyAtTimestamp: 0
		}
	],
	plantStorage: [
		{ plantId: 1, quantity: 3, maxCapacity: 10 }
	],
	hasSeed: true,
	seedPlantId: 2,
	totalPlots: 2,
	accessMode: GardenAccessMode.FULL,
	wateringAvailableAt: null as number | null,
	eligibility: {
		canHarvest: true,
		canPlantSeed: true,
		canWaterGarden: false,
		canCompost: true
	}
};

export function createGardenData(overrides?: GardenDataOverrides): NonNullable<HomeFeatureHandlerContext["homeData"]["garden"]> {
	return {
		...DEFAULT_GARDEN_DATA,
		...overrides
	};
}

/**
 * Default home data for tests
 */
export function createHomeData(options?: {
	garden?: ReturnType<typeof createGardenData> | undefined;
	chest?: HomeFeatureHandlerContext["homeData"]["chest"];
	upgradeStation?: HomeFeatureHandlerContext["homeData"]["upgradeStation"];
	cookingLevel?: number;
}): HomeFeatureHandlerContext["homeData"] {
	return {
		level: 3,
		cooking: { level: options?.cookingLevel ?? 0 },
		features: {
			bedHealthRegeneration: 10,
			gardenEarthQuality: GardenEarthQuality.RICH,
			gardenPlots: 2,
			chestSlots: { weapon: 1, armor: 1, object: 1, potion: 1 },
			hasUpgradeStation: true,
			cookingSlots: 0
		},
		garden: options && "garden" in options ? options.garden : createGardenData(),
		chest: options?.chest,
		upgradeStation: options?.upgradeStation
	} as unknown as HomeFeatureHandlerContext["homeData"];
}

/**
 * Build a complete HomeFeatureHandlerContext for testing
 */
export function createHandlerContext(overrides?: Partial<{
	homeData: HomeFeatureHandlerContext["homeData"];
	lng: typeof LANGUAGE[keyof typeof LANGUAGE];
	collectorTime: number;
	user: HomeFeatureHandlerContext["user"];
	packet: HomeFeatureHandlerContext["packet"];
}>): HomeFeatureHandlerContext {
	const user = overrides?.user ?? createMockUser();
	return {
		context: createMockContext(),
		packet: overrides?.packet ?? createMockPacket(),
		homeData: overrides?.homeData ?? createHomeData(),
		lng: overrides?.lng ?? LANGUAGE.FRENCH,
		user,
		pseudo: "TestPlayer",
		collectorTime: overrides?.collectorTime ?? 60000
	};
}
