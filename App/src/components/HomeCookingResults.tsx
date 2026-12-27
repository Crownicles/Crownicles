import { ReactNode } from "react";
import {
	CraftResult, CookingOutcome
} from "ws-packets/src/objects/Cooking";
import {
	Note, SectionHeader
} from "@/src/design/Primitives";
import { formatSignedNumber } from "@/src/display/Amounts";
import { materialName } from "@/src/display/Resources";
import { i18n } from "@/src/translations/i18n";
import {
	ExpandableList, Fact
} from "@/src/design/Sections";

/** What did not fit in the reserve is only worth telling when it happens. */
function foodGain(food: NonNullable<CraftResult["petFood"]>): string {
	return food.storedQuantity === food.quantity
		? formatSignedNumber(food.quantity)
		: i18n.t("app:cooking.foodStored", {
			quantity: food.quantity, stored: food.storedQuantity
		});
}

function PetFoodResult({ food }: { food: NonNullable<CraftResult["petFood"]> }): ReactNode {
	return <>
		<Fact label={i18n.t(`models:foods.${food.type}`, {
			count: food.quantity, context: "capitalized"
		})} value={foodGain(food)} />
		{food.fedFromSurplus ? <Note>{i18n.t("app:cooking.petFed")}</Note> : null}
		{food.surplusMaterialId ? <Fact label={materialName(food.surplusMaterialId)} value={formatSignedNumber(food.surplusMaterialQuantity ?? 0)} /> : null}
	</>;
}

function CraftRewards({ result }: { result: CraftResult }): ReactNode {
	return <>
		{result.potionId ? <Fact label={i18n.t("app:cooking.potion")} value={i18n.t(`models:potions.${result.potionId}`)} /> : null}
		{result.failedPotionId ? <Fact label={i18n.t("app:cooking.consolation")} value={i18n.t(`models:potions.${result.failedPotionId}`)} /> : null}
		{result.petFood ? <PetFoodResult food={result.petFood} /> : null}
		{result.material ? <Fact label={materialName(result.material.materialId)} value={formatSignedNumber(result.material.quantity)} /> : null}
		{result.materialSaved ? <Note>{i18n.t("app:cooking.savedMaterial", { material: i18n.t(`models:materials.${result.materialSaved}`) })}</Note> : null}
		{result.bonusOutput ? <Note>{i18n.t("app:cooking.bonusOutput")}</Note> : null}
	</>;
}

function CookingProgress({ result }: { result: CraftResult }): ReactNode {
	return <>
		{result.cookingLevelUp
			? <Note>{i18n.t("app:cooking.levelUp", {
				level: result.menu.cookingLevel, grade: i18n.t(`models:cooking.grades.${result.menu.cookingGrade}`)
			})}</Note>
			: null}
		{result.masterChefBadgeEarned ? <Note>{i18n.t("app:cooking.badge", { badge: i18n.t("app:reference.badges.names.master_chef") })}</Note> : null}
		{result.discoveredRecipes?.map(recipe => <Note key={recipe.recipeId}>{i18n.t("app:cooking.discovered", {
			recipe: i18n.t(`models:cooking.recipes.${recipe.recipeId}`), level: recipe.level
		})}</Note>)}
		{result.discoveredRecipes?.some(recipe => recipe.firstDose) ? <Note>{i18n.t("app:cooking.firstDose")}</Note> : null}
	</>;
}

function CraftedResult({ result }: { result: CraftResult }): ReactNode {
	if (result.error) {
		return null;
	}
	return <>
		<SectionHeader>{result.success
			? i18n.t("app:cooking.success")
			: i18n.t("app:cooking.failedRecipe", { recipe: i18n.t(`models:cooking.recipes.${result.recipeId}`) })}</SectionHeader>
		<ExpandableList><CraftRewards result={result} /><Fact label={i18n.t("app:cooking.xpGained")} value={formatSignedNumber(result.cookingXpGained)} /></ExpandableList>
		<CookingProgress result={result} />
	</>;
}

export function HomeCookingResults({ outcome }: { outcome: CookingOutcome | null }): ReactNode {
	if (!outcome) {
		return null;
	}
	switch (outcome.kind) {
		case "furnace": return <Note>{i18n.t(outcome.woodConsumed ? "app:cooking.woodConsumed" : "app:cooking.woodSaved", { material: i18n.t(`models:materials.${outcome.woodMaterialId}`) })}</Note>;
		case "crafted": return <CraftedResult result={outcome.result} />;
		default: return null;
	}
}
