import {
	ReactNode, useState
} from "react";
import { makeFromClientPacket } from "ws-packets/src/MakePackets";
import { FromClientPacket } from "ws-packets/src/fromClient/FromClientPacket";
import {
	PetSellReq, PetSellToPlayerReq
} from "ws-packets/src/fromClient/PetManagementReq";
import { PetManagementRes } from "ws-packets/src/fromServer/pet/PetManagementRes";
import { PetNotFound } from "ws-packets/src/fromServer/pet/PetNotFound";
import { OwnedPet } from "ws-packets/src/objects/OwnedPet";
import {
	FoundPlayer, PLAYER_SEARCH_PURPOSES
} from "ws-packets/src/objects/PlayerSearch";
import {
	PlayerRow, PlayerSearch
} from "@/src/components/PlayerSearch";
import {
	CommandMenu, CommandMenuState, useCommandMenus
} from "@/src/store/useInventoryMenus";
import {
	Button, ButtonRow, Note, SectionHeader, StoryNote
} from "@/src/design/Primitives";
import { TextField } from "@/src/design/Inputs";
import { FormBlock } from "@/src/design/KeyboardAvoidance";
import { petManagementPacketRefusal } from "@/src/collectors/PetManagementOutcome";
import {
	petIcon, petTitle
} from "@/src/display/PetDisplay";
import { i18n } from "@/src/translations/i18n";
import {
	EntryRow, ExpandableList, Refusal
} from "@/src/design/Sections";
import {
	checkWholeNumber, RANK_RANGE
} from "@/src/rules/InputChecks";
import { formatNumber } from "@/src/display/Amounts";
import { gameRules } from "@/src/rules/GameRules";

const SALE_MENU: CommandMenu = {
	request: PetSellReq, emptyPacket: PetNotFound, emptyMessage: "app:pet.noPet", outcomePackets: [PetManagementRes], refusal: petManagementPacketRefusal
};

/** Who the pet is offered to: a player found by name or, on a server that cannot, a rank. */
type Buyer = {

	/** The offer to send at a price, or null while no buyer is chosen. */
	offer: ((price: number) => FromClientPacket) | null;
	field: ReactNode;
};

type BuyerFieldState = {
	pending: boolean; onEdit: () => void;
};

function useBuyerByRank({
	pending, onEdit
}: BuyerFieldState): Buyer {
	const [rank, setRank] = useState("");
	const buyerRank = checkWholeNumber(rank, RANK_RANGE);
	return {
		offer: buyerRank.lock === null
			? (price): FromClientPacket => makeFromClientPacket(PetSellReq, {
				rank: buyerRank.value, price
			})
			: null,
		field: <TextField
			label={i18n.t("app:pet.sale.rank")}
			value={rank}
			onChangeText={(value): void => {
				setRank(value);
				onEdit();
			}}
			keyboardType="number-pad"
			editable={!pending}
			hint={i18n.t("app:inputHints.rank")}
			lock={buyerRank.lock}
		/>
	};
}

function useBuyerByName({
	pending, onEdit, minLength
}: BuyerFieldState & { minLength: number }): Buyer {
	const [buyer, setBuyer] = useState<FoundPlayer | null>(null);
	const choose = (player: FoundPlayer | null): void => {
		setBuyer(player);
		onEdit();
	};
	return {
		offer: buyer
			? (price): FromClientPacket => makeFromClientPacket(PetSellToPlayerReq, {
				playerRef: buyer.playerRef, price
			})
			: null,
		field: buyer
			? <>
				<SectionHeader>{i18n.t("app:pet.sale.buyer")}</SectionHeader>
				<ExpandableList><PlayerRow player={buyer} action={i18n.t("app:playerSearch.change")} disabled={pending} onPress={(): void => choose(null)} /></ExpandableList>
			</>
			: <>
				<SectionHeader>{i18n.t("app:pet.sale.buyer")}</SectionHeader>
				<PlayerSearch purpose={PLAYER_SEARCH_PURPOSES.PET_SALE} minLength={minLength} action={i18n.t("app:playerSearch.choose")} pending={pending} onChoose={choose} />
			</>
	};
}

function PetSaleForm({
	pet, sale, buyer
}: {
	pet: OwnedPet; sale: CommandMenuState; buyer: Buyer;
}): ReactNode {
	const [price, setPrice] = useState("");
	const {
		pending, message, open, clearMessage
	} = sale;
	const { offer } = buyer;
	const { sellPrice } = gameRules().pet;
	const salePrice = checkWholeNumber(price, sellPrice);
	return <>
		<ExpandableList><EntryRow title={`${petIcon(pet)} ${petTitle(pet)}`} /></ExpandableList>
		<StoryNote>{i18n.t("app:pet.sale.terms")}</StoryNote>
		{buyer.field}
		<Note>{i18n.t("app:pet.sale.buyerTerms")}</Note>
		<FormBlock>
			<TextField
				label={i18n.t("app:pet.sale.price")}
				value={price}
				onChangeText={(value): void => {
					setPrice(value);
					clearMessage();
				}}
				keyboardType="number-pad"
				editable={!pending}
				hint={i18n.t("app:inputHints.range", {
					min: formatNumber(sellPrice.min), max: formatNumber(sellPrice.max)
				})}
				lock={salePrice.lock}
			/>
			{message ? <Refusal>{message}</Refusal> : null}
			<ButtonRow><Button
				variant="primary"
				disabled={pending || !offer || salePrice.lock !== null}
				onPress={(): void => {
					if (offer && salePrice.lock === null) {
						open(SALE_MENU, offer(salePrice.value)).catch(console.error);
					}
				}}
			>{i18n.t("app:pet.sale.offer")}</Button></ButtonRow>
		</FormBlock>
	</>;
}

function PetSaleByRank({ pet }: { pet: OwnedPet }): ReactNode {
	const sale = useCommandMenus();
	return <PetSaleForm pet={pet} sale={sale} buyer={useBuyerByRank({
		pending: sale.pending, onEdit: sale.clearMessage
	})} />;
}

function PetSaleByName({
	pet, minLength
}: {
	pet: OwnedPet; minLength: number;
}): ReactNode {
	const sale = useCommandMenus();
	return <PetSaleForm pet={pet} sale={sale} buyer={useBuyerByName({
		pending: sale.pending, onEdit: sale.clearMessage, minLength
	})} />;
}

export function PetSale({ pet }: { pet: OwnedPet }): ReactNode {
	const { playerSearch } = gameRules();
	return playerSearch ? <PetSaleByName pet={pet} minLength={playerSearch.minLength} /> : <PetSaleByRank pet={pet} />;
}
