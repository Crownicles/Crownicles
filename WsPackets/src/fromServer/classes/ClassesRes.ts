import { FromServerPacket } from "../FromServerPacket";

export class ClassesRes extends FromServerPacket {
	public static readonly wireName = "ClassesRes";

	public classId!: number;

	/** Defense style of the former class, forgotten because the new one does not offer it. */
	public lostDefensePersonality?: string;
}

export class ClassesCooldownRes extends FromServerPacket {
	public static readonly wireName = "ClassesCooldownRes";

	public timestamp!: number;
}

export class ClassesCancelRes extends FromServerPacket {
	public static readonly wireName = "ClassesCancelRes";
}
