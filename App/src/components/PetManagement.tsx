import { ReactNode } from "react";
import { makeFromClientPacket } from "ws-packets/src/MakePackets";
import {
	GuildShelterReq, PetTransferReq, PetFreeReq
} from "ws-packets/src/fromClient/PetManagementReq";
import {
	GuildShelterRes, GuildShelterEmptyRes, PetManagementRes
} from "ws-packets/src/fromServer/pet/PetManagementRes";
import { PetNotFound } from "ws-packets/src/fromServer/pet/PetNotFound";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	PET_MANAGEMENT_DATA_KINDS, PET_MANAGEMENT_REACTION_KINDS, ReactionCollectorDataOf
} from "ws-packets/src/fromServer/collectors";
import { OwnedPet } from "ws-packets/src/objects/OwnedPet";
import {
	ShelterPet, ShelterReleaseTerms
} from "ws-packets/src/objects/PetManagement";
import { GameClient } from "@/src/networking/GameClient";
import { useOwnGuild } from "@/src/store/useGuild";
import { useGameQuery } from "@/src/store/useGameQuery";
import { useOwnPet } from "@/src/store/useKnownPet";
import { GAME_ENTITIES } from "@/src/store/GameEntities";
import {
	CommandMenu, useCommandMenus
} from "@/src/store/useInventoryMenus";
import { GameQueryContent } from "@/src/components/GameQueryContent";
import {
	Button, ButtonRow, EmptyState, Note, SectionHeader
} from "@/src/design/Primitives";
import {
	ActionBanner, ExpandableEntry, ExpandableList, Lock, LockHint, Refusal, Standing
} from "@/src/design/Sections";
import {
	ArrowRight, Clock3, LogOut
} from "@/src/design/FightIcons";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import {
	ExpandedEntry, useExpandedEntry
} from "@/src/design/useExpandedEntry";
import { useAfterDismissal } from "@/src/design/useAfterDismissal";
import { AppIcons } from "@/src/AppIcons";
import {
	petIcon, petMood, petName, petRarity, petTitle
} from "@/src/display/PetDisplay";
import { i18n } from "@/src/translations/i18n";
import {
	petManagementPacketRefusal, probationMessage
} from "@/src/collectors/PetManagementOutcome";
import { formatMoney } from "@/src/display/Amounts";
import { formatTimeUntil } from "@/src/display/ItemEffects";
import { CLAIMABLES_TICK_MS } from "@/src/store/useClaimables";
import { useCurrentTime } from "@/src/store/useCurrentTime";

export const PET_MANAGEMENT_MENUS = {
	TRANSFER: {
		request: PetTransferReq, emptyPacket: PetNotFound, emptyMessage: "app:pet.noPet", outcomePackets: [PetManagementRes], refusal: petManagementPacketRefusal
	},
	FREE: {
		request: PetFreeReq, emptyPacket: PetNotFound, emptyMessage: "app:pet.noPet", outcomePackets: [PetManagementRes], refusal: petManagementPacketRefusal
	}
} satisfies Record<string, CommandMenu>;

type Boarder = {
	slot: number; pet: OwnedPet;
};

/** What the player pressed, before the server says which reaction carries it out. */
type Transfer = { kind: "deposit" } | { kind: "boarder" } & Boarder;

type TransferData = ReactionCollectorDataOf<typeof PET_MANAGEMENT_DATA_KINDS.TRANSFER>["data"];

/** The shelter list carries no identifier, so a boarder is only acted upon while it still matches. */
function petSignature(pet: OwnedPet): string {
	return JSON.stringify([
		pet.typeId,
		pet.rarity,
		pet.sex,
		pet.nickname
	]);
}

function reactionOrNull(index: number): number | null {
	return index < 0 ? null : index;
}

function takesBoarder(reaction: ReactionCollectorCreation["reactions"][number], petEntityId: number): boolean {
	return (reaction.type === PET_MANAGEMENT_REACTION_KINDS.WITHDRAW || reaction.type === PET_MANAGEMENT_REACTION_KINDS.SWITCH)
		&& reaction.data.petEntityId === petEntityId;
}

/** The identifier of the pressed boarder, unless another pet took its place meanwhile. */
function boarderEntityId(shelterPets: ShelterPet[], pressed: Boarder): number | null {
	const boarder = shelterPets[pressed.slot];
	return boarder && petSignature(pressed.pet) === petSignature(boarder.pet) ? boarder.petEntityId : null;
}

function boarderReaction(collector: ReactionCollectorCreation, shelter: TransferData, pressed: Boarder): number | null {
	const petEntityId = boarderEntityId(shelter.shelterPets, pressed);
	return petEntityId === null ? null : reactionOrNull(collector.reactions.findIndex(reaction => takesBoarder(reaction, petEntityId)));
}

/** The reaction that asks to confirm the release of a boarder, or nothing when the shelter moved and the player must choose again. */
function releaseReaction(collector: ReactionCollectorCreation, pressed: Boarder): number | null {
	if (collector.data.type !== PET_MANAGEMENT_DATA_KINDS.FREE_SELECT) {
		return null;
	}
	const petEntityId = boarderEntityId(collector.data.data.shelterPets, pressed);
	return petEntityId === null
		? null
		: reactionOrNull(collector.reactions.findIndex(reaction => reaction.type === PET_MANAGEMENT_REACTION_KINDS.FREE_SELECT && reaction.data.petEntityId === petEntityId));
}

/** The reaction to answer with, or nothing when the shelter moved and the player must choose again. */
function transferReaction(collector: ReactionCollectorCreation, transfer: Transfer): number | null {
	if (collector.data.type !== PET_MANAGEMENT_DATA_KINDS.TRANSFER) {
		return null;
	}
	return transfer.kind === "deposit"
		? reactionOrNull(collector.reactions.findIndex(reaction => reaction.type === PET_MANAGEMENT_REACTION_KINDS.DEPOSIT))
		: boarderReaction(collector, collector.data.data, transfer);
}

function PetEntry({
	pet, action, expanded, onToggle, onDismissed, testID
}: {
	pet: OwnedPet;
	action: ReactNode;
	expanded: boolean;
	onToggle: () => void;
	onDismissed: () => void;
	testID: string;
}): ReactNode {
	return <ExpandableEntry
		emblem={<TwemojiIcon emoji={petIcon(pet)} size={26} />}
		label={petTitle(pet)}
		caption={`${petRarity(pet)} · ${petMood(pet)}`}
		expanded={expanded}
		onToggle={onToggle}
		onDismissed={onDismissed}
		testID={testID}
	>{action}</ExpandableEntry>;
}

type ShelterProps = {
	ownPet?: OwnedPet; boarders: OwnedPet[]; guildName?: string; maxCount?: number; releaseTerms?: ShelterReleaseTerms;
};

/** What the shelter rows share: which one is unfolded, and how a pet is moved from there. */
type ShelterActions = {
	unfolding: ExpandedEntry<string>; pending: boolean; transfer: (target: Transfer) => void; release: (boarder: Boarder) => void; onDismissed: () => void;
};

function shelterLock({
	boarders, maxCount
}: ShelterProps): Lock | undefined {
	return maxCount !== undefined && boarders.length >= maxCount
		? { reason: i18n.t("app:pet.management.shelterFull") }
		: undefined;
}

function OwnPetSection({
	ownPet, full, actions
}: {
	ownPet?: OwnedPet; full?: Lock; actions: ShelterActions;
}): ReactNode {
	if (!ownPet) {
		return <ExpandableList><EmptyState>{i18n.t("app:pet.management.noOwnPet")}</EmptyState></ExpandableList>;
	}
	return <ExpandableList><PetEntry
		pet={ownPet}
		expanded={actions.unfolding.isExpanded("own")}
		onToggle={(): void => actions.unfolding.toggle("own")}
		onDismissed={actions.onDismissed}
		testID="shelter-own-pet"
		action={<ActionBanner
			icon={ArrowRight}
			label={i18n.t("app:pet.management.deposit", { pet: petName(ownPet) })}
			pending={actions.pending}
			{...full ? { lock: full } : {}}
			onPress={(): void => actions.transfer({ kind: "deposit" })}
			testID="shelter-deposit"
		/>}
	/></ExpandableList>;
}

/** Why a boarder cannot be freed yet, in the order Core enforces it. */
function releaseLock(terms: ShelterReleaseTerms, slot: number, now: number): Lock | undefined {
	if (terms.probationEndsAt !== undefined && terms.probationEndsAt > now) {
		return {
			reason: i18n.t("app:pet.management.freeProbation", { duration: formatTimeUntil(terms.probationEndsAt) }), icon: Clock3
		};
	}
	if (terms.cooldownEndsAt !== undefined && terms.cooldownEndsAt > now) {
		return {
			reason: i18n.t("app:pet.management.cooldown", { duration: formatTimeUntil(terms.cooldownEndsAt) }), icon: Clock3
		};
	}
	const missingMoney = terms.pets[slot]?.missingMoney;
	return missingMoney ? { reason: i18n.t("app:pet.management.missingMoney", { money: formatMoney(missingMoney) }) } : undefined;
}

/** Letting a boarder go for good, under what is done every day with it; the server then asks to confirm. */
function BoarderRelease({
	boarder, terms, actions
}: {
	boarder: Boarder; terms?: ShelterReleaseTerms; actions: ShelterActions;
}): ReactNode {
	const now = useCurrentTime(CLAIMABLES_TICK_MS);
	const lock = terms && releaseLock(terms, boarder.slot, now);
	return <>
		<ButtonRow><Button variant="danger" icon={LogOut} disabled={actions.pending || lock !== undefined} onPress={(): void => actions.release(boarder)}>
			{i18n.t("app:pet.management.freePet", { pet: petName(boarder.pet) })}
		</Button></ButtonRow>
		{lock ? <LockHint lock={lock} testID={`shelter-free-lock-${boarder.slot}`} /> : null}
	</>;
}

function BoardersSection({
	boarders, hasOwnPet, releaseTerms, actions
}: Pick<ShelterProps, "boarders" | "releaseTerms"> & {
	hasOwnPet: boolean; actions: ShelterActions;
}): ReactNode {
	const probation = releaseTerms?.probationEndsAt;
	if (!boarders.length) {
		return <ExpandableList><EmptyState>{i18n.t("app:pet.management.emptyShelter")}</EmptyState></ExpandableList>;
	}

	// The shelter list carries no identifier: a boarder is known by its slot.
	const slots = boarders.map((pet, slot) => ({
		pet, slot
	}));
	return <ExpandableList>{slots.map(({
		pet, slot
	}) => <PetEntry
		key={slot}
		pet={pet}
		expanded={actions.unfolding.isExpanded(`boarder-${slot}`)}
		onToggle={(): void => actions.unfolding.toggle(`boarder-${slot}`)}
		onDismissed={actions.onDismissed}
		testID={`shelter-boarder-${slot}`}
		action={<><ActionBanner
			icon={ArrowRight}
			label={i18n.t(hasOwnPet ? "app:pet.management.switch" : "app:pet.management.withdraw", { pet: petName(pet) })}
			pending={actions.pending}
			{...probation === undefined ? {} : { lock: { reason: probationMessage(probation) } }}
			onPress={(): void => actions.transfer({
				kind: "boarder", slot, pet
			})}
			testID={`shelter-take-${slot}`}
		/>
		<BoarderRelease
			boarder={{
				slot, pet
			}}
			{...releaseTerms ? { terms: releaseTerms } : {}}
			actions={actions}
		/></>}
	/>)}</ExpandableList>;
}

/** The shelter and the transfers it allows on one screen: a pet is moved from where it is shown. */
function ShelterContent(props: ShelterProps): ReactNode {
	const {
		ownPet, boarders, guildName, maxCount, releaseTerms
	} = props;
	const unfolding = useExpandedEntry<string>();
	const {
		pending, message, open
	} = useCommandMenus();
	const shelterIcon = AppIcons.getIconOrNull("city.guildDomain.shelter");
	const occupancy = maxCount === undefined
		? String(boarders.length)
		: i18n.t("app:profile.formats.progress", {
			value: boarders.length, max: maxCount
		});
	const full = shelterLock(props);
	const confirmation = useAfterDismissal();

	/*
	 * The row folds back as soon as something is asked from it: once the shelter refreshes, its slot holds
	 * another pet, and a sheet left open would offer to act on the wrong one. The request leaves once
	 * the sheet is put away, so a window the server answers with is not lost behind it.
	 */
	const ask = (menu: CommandMenu, reactionOf: (collector: ReactionCollectorCreation) => number | null): void => {
		confirmation.defer(() => {
			open(menu, undefined, reactionOf).catch(console.error);
		});
		unfolding.collapse();
	};
	const actions: ShelterActions = {
		unfolding,
		pending,
		transfer: (target): void => ask(PET_MANAGEMENT_MENUS.TRANSFER, collector => transferReaction(collector, target)),
		release: (boarder): void => ask(PET_MANAGEMENT_MENUS.FREE, collector => releaseReaction(collector, boarder)),
		onDismissed: confirmation.onDismissed
	};
	return <>
		<Standing
			testID="shelter-standing"
			emblem={shelterIcon ? <TwemojiIcon emoji={shelterIcon} size={40} /> : null}
			caption={i18n.t("app:pet.management.shelter")}
			title={guildName ?? i18n.t("app:guild.eyebrow")}
			subtitle={i18n.t("app:pet.management.boarders", { count: boarders.length })}
		/>
		{message ? <Refusal>{message}</Refusal> : null}
		<SectionHeader first>{i18n.t("app:pet.management.ownPet")}</SectionHeader>
		<OwnPetSection {...ownPet ? { ownPet } : {}} {...full ? { full } : {}} actions={actions} />
		<SectionHeader action={{ hint: occupancy }}>{i18n.t("app:pet.management.boardersTitle")}</SectionHeader>
		<BoardersSection boarders={boarders} hasOwnPet={ownPet !== undefined} {...releaseTerms ? { releaseTerms } : {}} actions={actions} />
		<Note>{i18n.t("app:pet.management.transferHint")}</Note>
	</>;
}

/** An empty shelter is answered without the guild's name: it is read from the guild itself. */
function EmptyShelter({ ownPet }: Pick<ShelterProps, "ownPet">): ReactNode {
	const guild = useOwnGuild();
	const guildName = guild.status === "ready" ? guild.data.data?.name : undefined;
	return <ShelterContent {...ownPet ? { ownPet } : {}} boarders={[]} {...guildName ? { guildName } : {}} />;
}

export function GuildShelter(): ReactNode {
	const shelter = useGameQuery(GAME_ENTITIES.SHELTER, () => GameClient.request(makeFromClientPacket(GuildShelterReq, {}), GuildShelterRes, [GuildShelterEmptyRes]));
	const own = useOwnPet();
	const ownPet = own.status === "ready" ? { ownPet: own.data.pet } : {};
	if (shelter.status === "empty") {
		return <EmptyShelter {...ownPet} />;
	}
	return <GameQueryContent state={shelter} entity={GAME_ENTITIES.SHELTER}>{data => <ShelterContent
		{...ownPet}
		boarders={data.pets}
		guildName={data.guildName}
		maxCount={data.maxCount}
		{...data.releaseTerms ? { releaseTerms: data.releaseTerms } : {}}
	/>}</GameQueryContent>;
}
