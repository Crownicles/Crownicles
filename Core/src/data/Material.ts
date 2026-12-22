import { DataControllerString } from "./DataController";
import { Data } from "./Data";
import { MaterialType } from "../../../Lib/src/types/MaterialType";
import { MaterialRarity } from "../../../Lib/src/types/MaterialRarity";
import { RandomUtils } from "../../../Lib/src/utils/RandomUtils";
import { MaterialLootConstants } from "../../../Lib/src/constants/MaterialLootConstants";

export class Material extends Data<string> {
	public readonly type!: MaterialType;

	public readonly rarity!: MaterialRarity;

	/**
	 * Whether the material can be looted anywhere: meteoric iron is only found in the crater of a fireball
	 */
	public isLootable(): boolean {
		return !this.tags?.includes(MaterialLootConstants.TAGS.CRATER_ONLY);
	}
}

export class MaterialDataController extends DataControllerString<Material> {
	static readonly instance: MaterialDataController = new MaterialDataController("materials");

	static readonly materialsTypeCache: Map<string, Material[]> = new Map<string, Material[]>();

	newInstance(): Material {
		return new Material();
	}

	public getMaterialsFromType(type: MaterialType): Material[] {
		let materials = MaterialDataController.materialsTypeCache.get(type);

		if (!materials) {
			materials = this.getLootableMaterials().filter(material => material.type === type);
			MaterialDataController.materialsTypeCache.set(type, materials);
		}

		return materials;
	}

	public getAllMaterials(): Material[] {
		return this.getValuesArray();
	}

	/**
	 * Materials which can be drawn at random: fights, small events, shops and event outcomes
	 */
	public getLootableMaterials(): Material[] {
		return this.getValuesArray().filter(material => material.isLootable());
	}

	public getRandomMaterialFromRarity(rarity: MaterialRarity): Material | null {
		const materials = this.getLootableMaterials().filter(material => material.rarity === rarity);
		if (materials.length === 0) {
			return null;
		}
		return RandomUtils.crowniclesRandom.pick(materials);
	}
}
