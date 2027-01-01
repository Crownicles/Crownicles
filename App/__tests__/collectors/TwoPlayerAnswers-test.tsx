import {
	fireEvent, render, screen
} from "@testing-library/react-native";
import {
	QueryClient, QueryClientProvider
} from "@tanstack/react-query";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	GENERIC_REACTION_KINDS, PET_MANAGEMENT_DATA_KINDS
} from "ws-packets/src/fromServer/collectors";
import {
	CommandRejection, COMMAND_REJECTIONS, UNAVAILABILITY_CAUSES
} from "ws-packets/src/objects/CommandRejection";
import { OwnedPet } from "ws-packets/src/objects/OwnedPet";
import { PET_SALE_ROLES } from "ws-packets/src/objects/PetManagement";
import { GuildOutcome } from "@/src/collectors/GuildOutcome";
import { PetManagementOutcome } from "@/src/collectors/PetManagementOutcome";
import { PetSellCollector } from "@/src/collectors/PetSellCollector";
import { GameQueryContent } from "@/src/components/GameQueryContent";
import { GAME_ENTITIES } from "@/src/store/GameEntities";

jest.mock("expo-router", () => ({ useFocusEffect: jest.fn() }));
jest.mock("@/src/store/usePlayerProfile", () => ({ usePlayerProfile: (): object => ({
	status: "ready", data: { money: 5_000 }
}) }));

const GOOSE: OwnedPet = {
	typeId: 1, nickname: "Oie", rarity: 1, sex: "f", loveLevel: 3, force: 10, feedDelay: 0, iridescent: false
};

describe("a pet sold from one player to another (#5303)", () => {
	it("lets the buyer decline in so many words, and not only by going back", async () => {
		const choose = jest.fn();
		const collector = Object.assign(new ReactionCollectorCreation(), {
			id: "sale",
			endTime: Date.now() + 60_000,
			data: {
				type: PET_MANAGEMENT_DATA_KINDS.SELL,
				data: {
					pet: GOOSE, price: 2_000, role: PET_SALE_ROLES.BUYER, sellerName: "Aster", buyerName: "Brume"
				}
			},
			reactions: [
				{
					type: GENERIC_REACTION_KINDS.ACCEPT, data: {}
				},
				{
					type: GENERIC_REACTION_KINDS.REFUSE, data: {}
				}
			]
		});
		await render(<PetSellCollector collector={collector} onChoose={choose} submitting={false} />);
		await fireEvent.press(screen.getByText("Refuser l'offre"));
		expect(choose).toHaveBeenCalledWith(1);
	});

	it.each([
		{
			side: "the buyer", paid: 2_000, told: /^Vous avez payé 2\s000/u
		},
		{
			side: "the seller", paid: undefined, told: /^Trésorerie de Veilleurs : \+1\s900/u
		}
	])("tells $side their own amount", async ({
		paid, told
	}) => {
		await render(<PetManagementOutcome
			outcome={{
				type: "sold", pet: GOOSE, guildName: "Veilleurs", treasuryEarned: 1_900, ...paid === undefined ? {} : { paid }
			}}
			onContinue={jest.fn()}
		/>);
		expect(screen.getByText(told)).toBeTruthy();
	});

	it("tells an invitation without an answer in two lines, none of which is cut", async () => {
		await render(<GuildOutcome
			outcome={{
				type: "memberAction", action: "refused", guildName: "Veilleurs", memberName: "Brume", isSelf: false
			}}
			onContinue={jest.fn()}
		/>);
		expect(screen.getByText("Brume ne rejoint pas la guilde")).toBeTruthy();
		expect(screen.getByText("Invitation refusée ou expirée.")).toBeTruthy();
	});
});

describe("a guild joined", () => {
	it.each([
		{
			isSelf: true, told: "Vous avez rejoint la guilde Veilleurs."
		},
		{
			isSelf: false, told: "Brume a rejoint la guilde."
		}
	])("speaks to the one who reads it (themself: $isSelf)", async ({
		isSelf, told
	}) => {
		await render(<GuildOutcome
			outcome={{
				type: "memberAction", action: "joined", guildName: "Veilleurs", memberName: "Brume", isSelf
			}}
			onContinue={jest.fn()}
		/>);
		expect(screen.getByText(told)).toBeTruthy();
	});
});

describe("a page the server could not fill", () => {
	async function renderRejected(rejection: CommandRejection): Promise<void> {
		await render(<QueryClientProvider client={new QueryClient()}>
			<GameQueryContent state={{
				status: "failed", rejection
			}} entity={GAME_ENTITIES.PROFILE}>{(): null => null}</GameQueryContent>
		</QueryClientProvider>);
	}

	it("offers to try again after a failure, not after a refusal of the game", async () => {
		await renderRejected({
			type: COMMAND_REJECTIONS.UNAVAILABLE, cause: UNAVAILABILITY_CAUSES.INTERNAL
		});
		expect(screen.getByText("Réessayer")).toBeTruthy();
		await renderRejected({ type: COMMAND_REJECTIONS.GUILD });
		expect(screen.queryByText("Réessayer")).toBeNull();
	});
});
