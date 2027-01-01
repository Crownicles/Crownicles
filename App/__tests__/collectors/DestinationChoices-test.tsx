import {
	fireEvent, render, screen
} from "@testing-library/react-native";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	REPORT_COLLECTOR_DATA_KINDS, REPORT_COLLECTOR_REACTION_KINDS
} from "ws-packets/src/fromServer/collectors";
import { CollectorChoices } from "@/src/collectors/CollectorPrompt";
import * as ThemeContext from "@/src/design/ThemeContext";
import { PALETTES } from "@/src/design/Theme";
import { THEME_PREFERENCES } from "@/src/design/ThemePreference";

jest.mock("@/src/AppIcons", () => ({
	AppIcons: {
		getIconOrNull: (path: string): string | null => path.startsWith("mapTypes.") ? "🌲" : null,
		getIcon: (): string => "⛰️"
	}
}));

jest.mock("@/src/translations/i18n", () => ({
	i18n: {
		t: (key: string, options?: Record<string, string>): string => {
			switch (key) {
				case "app:collector.choices.destinationBiomes":
					return `${options?.destination}\n${options?.duration} · ${options?.biomes}`;
				case "app:collector.choices.destination":
					return `${options?.destination}\n${options?.duration}`;
				case "app:expedition.locationName":
					return `${options?.icon} ${options?.name}`;
				default:
					return key;
			}
		}
	}
}));

jest.mock("@/src/display/ItemEffects", () => ({
	...jest.requireActual("@/src/display/ItemEffects"),
	formatDurationMinutes: (minutes: number): string => `${minutes} min`
}));

const PLACE = "models:map_locations.2.name";

function destinationTo(biomes: string[]): ReactionCollectorCreation {
	return {
		id: "destination",
		endTime: Date.now() + 60_000,
		data: {
			type: REPORT_COLLECTOR_DATA_KINDS.DESTINATION, data: {}
		},
		reactions: [
			{
				type: REPORT_COLLECTOR_REACTION_KINDS.DESTINATION,
				data: {
					mapId: 2, mapTypeId: "fo", tripDurationMinutes: 120, biomes
				}
			},
			{
				type: REPORT_COLLECTOR_REACTION_KINDS.STAY_IN_CITY, data: {}
			}
		]
	} as ReactionCollectorCreation;
}

async function renderDestination(biomes: string[], onChoose = jest.fn()): Promise<void> {
	await render(<CollectorChoices collector={destinationTo(biomes)} onChoose={onChoose} />);
}

describe("destination choices", () => {
	afterEach(() => jest.restoreAllMocks());

	it("shows the landscape of the only biome, and next to it just the place and how far it is", async () => {
		await renderDestination(["forest"]);
		expect(screen.getByTestId("biome-forest")).toBeTruthy();
		expect(screen.queryByTestId("biome-split")).toBeNull();
		expect(screen.getByText(PLACE)).toBeTruthy();
		expect(screen.getByText("120 min")).toBeTruthy();
		expect(screen.queryByText(/models:biomes/)).toBeNull();
	});

	it("shares the picture between two biomes, the first received under the second one's half", async () => {
		await renderDestination(["mountain", "cave"]);
		expect(screen.getAllByTestId(/^biome-(mountain|cave)$/).map(image => image.props.testID)).toEqual(["biome-mountain", "biome-cave"]);
		expect(screen.getByTestId("biome-mountain").props.clipPath).toBeUndefined();
		expect(screen.getByTestId("biome-cave").props.clipPath).toBeTruthy();
		expect(screen.getByTestId("biome-split")).toBeTruthy();
	});

	it("still reads the biomes aloud, and answers with the position of the choice", async () => {
		const onChoose = jest.fn();
		await renderDestination(["mountain", "cave"], onChoose);
		const button = screen.getByRole("button", { name: /models:biomes\.mountain.*models:biomes\.cave/ });
		expect(button.props.accessibilityLabel).toContain(PLACE);
		await fireEvent.press(button);
		expect(onChoose).toHaveBeenCalledWith(0);
	});

	it("draws the stay in town before the roads, named after the town, and still answers with its position", async () => {
		const onChoose = jest.fn();
		await render(<CollectorChoices
			collector={destinationTo(["forest"])}
			onChoose={onChoose}
			lead={{
				type: REPORT_COLLECTOR_REACTION_KINDS.STAY_IN_CITY, caption: "Boug-Coton"
			}}
		/>);
		const [first, second] = screen.getAllByRole("button");
		expect(first.props.accessibilityLabel).toContain("app:collector.choices.stayInCity\nBoug-Coton");
		expect(second.props.accessibilityLabel).toContain(PLACE);
		expect(second.props.accessibilityLabel).not.toContain("Boug-Coton");
		await fireEvent.press(first);
		expect(onChoose).toHaveBeenCalledWith(1);
	});

	it("leaves out a biome this version does not know, on screen and aloud, and shows the others", async () => {
		await renderDestination(["volcano", "forest"]);
		expect(screen.getByTestId("biome-forest")).toBeTruthy();
		expect(screen.queryByTestId("biome-split")).toBeNull();
		expect(screen.getByRole("button", { name: /models:biomes\.forest/ }).props.accessibilityLabel).not.toContain("volcano");
	});

	it.each([
		["the only biome is unknown", ["volcano"]],
		["the biome has a name every object carries", ["toString"]],
		["no biome is sent", []]
	])("keeps the emoji, the place and how far it is when %s", async (_case, biomes) => {
		await renderDestination(biomes);
		expect(screen.queryByTestId(/^biome-/)).toBeNull();
		expect(screen.getByText(PLACE)).toBeTruthy();
		expect(screen.getByText("120 min")).toBeTruthy();
		expect(screen.getByRole("button", { name: new RegExp(PLACE) }).props.accessibilityLabel).toBe(`🌲 ${PLACE}\n120 min`);
	});

	it("dims the landscape in the dark theme only", async () => {
		await renderDestination(["forest"]);
		expect(screen.queryByTestId("biome-night")).toBeNull();
		jest.spyOn(ThemeContext, "useTheme").mockReturnValue({
			preference: THEME_PREFERENCES.DARK,
			scheme: THEME_PREFERENCES.DARK,
			colors: PALETTES[THEME_PREFERENCES.DARK],
			setPreference: jest.fn()
		});
		await renderDestination(["forest"]);
		expect(screen.getByTestId("biome-night")).toBeTruthy();
	});
});
