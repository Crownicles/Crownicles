import { render } from "@testing-library/react-native";
import { GuildData } from "ws-packets/src/objects/Guild";
import { GuildPageView } from "@/app/(protected)/(tabs)/guild/[page]";
import { useOwnGuild } from "@/src/store/useGuild";

const mockDismissTo = jest.fn();
jest.mock("expo-router", () => ({
	useRouter: (): object => ({ dismissTo: mockDismissTo }), useLocalSearchParams: (): object => ({}), useFocusEffect: jest.fn()
}));
jest.mock("@/src/store/useGuild", () => ({ useOwnGuild: jest.fn() }));
jest.mock("@/src/components/GameQueryContent", () => ({ GameQueryContent: (): null => null }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));

function own(guild: Partial<GuildData> | undefined): void {
	jest.mocked(useOwnGuild).mockReturnValue({
		status: "ready",
		data: {
			foundGuild: guild !== undefined, data: guild
		}
	} as ReturnType<typeof useOwnGuild>);
}

describe("the page to leave the guild", () => {
	beforeEach(() => mockDismissTo.mockClear());

	it("gives way to the guild tab once the guild is left, over whatever page opened it", async () => {
		own({ name: "Aurore" });
		const view = await render(<GuildPageView page="leave" onClose={jest.fn()} />);
		expect(mockDismissTo).not.toHaveBeenCalled();
		own(undefined);
		await view.rerender(<GuildPageView page="leave" onClose={jest.fn()} />);
		expect(mockDismissTo).toHaveBeenCalledWith("/guild");
	});

	it("stays when opened without a guild, to say so", async () => {
		own(undefined);
		await render(<GuildPageView page="leave" onClose={jest.fn()} />);
		expect(mockDismissTo).not.toHaveBeenCalled();
	});
});
