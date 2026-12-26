import {
	render, screen
} from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { ReportTravelSummaryRes } from "ws-packets/src/fromServer/report/ReportTravelSummaryRes";
import { ActivityExits } from "@/src/components/ActivityExits";
import { MissionRewardsBanner } from "@/src/components/MissionRewards";
import { SailBanner } from "@/src/components/SailReinforcement";
import { PALETTES } from "@/src/design/Theme";
import { THEME_PREFERENCES } from "@/src/design/ThemePreference";

jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIcon: (): string => "", getIconOrNull: (): null => null
} }));
jest.mock("@/src/translations/i18n", () => ({ i18n: {
	language: "fr", t: (key: string): string => key
} }));
jest.mock("@/src/store/useReportActions", () => {
	const idle = {
		submit: jest.fn(), pending: false, message: null
	};
	return {
		useActivityExit: (): object => idle, useSailReinforcement: (): object => idle
	};
});
jest.mock("@/src/store/MissionRewardsStore", () => ({
	missionRewardsStore: {},
	useClaimMissionRewards: (): jest.Mock => jest.fn(),
	useMissionRewards: (): object => ({ rewards: { missions: [{}] } })
}));

const { ink } = PALETTES[THEME_PREFERENCES.LIGHT];

type Drawn = {
	props: Record<string, unknown>; children: (Drawn | string)[];
};

function isDark(node: Drawn): boolean {
	const style = StyleSheet.flatten(node.props.style as object) as { backgroundColor?: string } | undefined;
	return style?.backgroundColor === ink || node.children.some(child => typeof child !== "string" && isDark(child));
}

function darkBanners(): number {
	return screen.getAllByRole("button").filter(button => isDark(button as unknown as Drawn)).length;
}

const EXITS = {
	wakeUp: { healthCost: 5 },
	setOff: {
		canSetOff: true, healthCost: 4
	}
} as unknown as ReportTravelSummaryRes;

describe("banners of the adventure", () => {
	it("draws light what does not move the story forward", async () => {
		await render(<><MissionRewardsBanner /><SailBanner sail={{ canReinforce: true }} /></>);
		expect(screen.getAllByRole("button")).toHaveLength(2);
		expect(darkBanners()).toBe(0);
	});

	it("keeps a single dark way out of a rest, and none when the report has better to do", async () => {
		const view = await render(<ActivityExits packet={EXITS} quiet={false} />);
		expect(screen.getAllByRole("button")).toHaveLength(2);
		expect(darkBanners()).toBe(1);
		await view.rerender(<ActivityExits packet={EXITS} quiet />);
		expect(darkBanners()).toBe(0);
	});
});
