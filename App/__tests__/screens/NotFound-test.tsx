import { render } from "@testing-library/react-native";
import { Redirect } from "expo-router";
import NotFoundScreen from "@/app/+not-found";

jest.mock("expo-router", () => ({ Redirect: jest.fn(({ href }: { href: string }) => href) }));

describe("unknown route", () => {
	it("leads home", async () => {
		jest.mocked(Redirect).mockReturnValue(null);
		await render(<NotFoundScreen />);
		expect(jest.mocked(Redirect).mock.calls[0][0]).toMatchObject({ href: "/" });
	});
});
