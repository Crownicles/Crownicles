import { ReactNode } from "react";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	GENERIC_REACTION_KINDS, PET_MANAGEMENT_DATA_KINDS
} from "ws-packets/src/fromServer/collectors";
import {
	Note, Screen
} from "@/src/design/Primitives";
import {
	Figures, FullScreen, QuestionSheet, Standing
} from "@/src/design/Sections";
import {
	CollectorChoices, CollectorDecision
} from "@/src/collectors/CollectorPrompt";
import { LogOut } from "@/src/design/FightIcons";
import { PetTransferScreen } from "@/src/collectors/PetTransferScreen";
import { useCollectorAnswer } from "@/src/collectors/useCollectorAnswer";
import { expeditionPetName } from "@/src/display/PetExpedition";
import { formatNumber } from "@/src/display/Amounts";
import { i18n } from "@/src/translations/i18n";

type ManagementProps = {
	collector: ReactionCollectorCreation; onChoose: (index: number) => void; submitting: boolean;
};

/** Letting a pet go is one irreversible question: which pet, from where and at what price, then yes or no. */
function FreeConfirmation({
	onClose, ...props
}: ManagementProps & { onClose: () => void }): ReactNode {
	const { collector } = props;
	if (collector.data.type !== PET_MANAGEMENT_DATA_KINDS.FREE_CONFIRM) {
		return null;
	}
	const {
		pet, freeCost, isFromShelter
	} = collector.data.data;
	return <QuestionSheet
		caption={i18n.t(isFromShelter ? "app:pet.management.shelter" : "app:pet.eyebrow")}
		title={i18n.t("app:pet.management.freePet", { pet: expeditionPetName(pet) })}
		onClose={onClose}
	>
		<Note>{i18n.t("app:pet.management.irreversible")}</Note>
		<Figures items={[
			{
				caption: i18n.t("app:pet.care.price"),
				...freeCost > 0
					? {
						value: formatNumber(freeCost), unit: "money"
					}
					: { value: i18n.t("app:city.free") }
			}
		]} />
		<CollectorDecision {...props} danger acceptIcon={LogOut} acceptLabel={i18n.t("app:pet.management.confirmFree")} />
	</QuestionSheet>;
}

export function PetManagementCollector({
	collector, onChoose, submitting
}: ManagementProps): ReactNode {
	const {
		answer, answered, locked
	} = useCollectorAnswer(collector, onChoose, submitting);
	const close = (): void => answer(collector.reactions.findIndex(reaction => reaction.type === GENERIC_REACTION_KINDS.REFUSE));

	/*
	 * The question is settled the moment the answer leaves: the window closes on its own instead of
	 * waiting for the server to stop the collector. Waiting would leave the player behind a locked
	 * screen if that packet never arrived, and would put the result window on top of this one.
	 */
	if (answered) {
		return null;
	}
	if (collector.data.type === PET_MANAGEMENT_DATA_KINDS.FREE_CONFIRM) {
		return <FreeConfirmation collector={collector} onChoose={answer} submitting={locked} onClose={close} />;
	}
	return <FullScreen onClose={close}>
		{collector.data.type === PET_MANAGEMENT_DATA_KINDS.TRANSFER
			? <PetTransferScreen collector={collector} locked={locked} onChoose={answer} onClose={close} />
			: <Screen>
				<Standing caption={i18n.t("app:pet.eyebrow")} title={i18n.t("app:pet.management.free")} />
				<CollectorChoices collector={collector} onChoose={answer} submitting={locked} />
			</Screen>}
	</FullScreen>;
}
