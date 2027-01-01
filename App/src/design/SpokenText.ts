import {
	isValidElement, ReactNode
} from "react";
import { spokenHeldBack } from "@/src/display/HeldBack";
import { unitName } from "@/src/display/Units";

/** What the blocks a row is made of say through their props: their texts, the reason of a lock, a value, a unit. */
type SpokenProps = {
	accessibilityLabel?: unknown; children?: ReactNode; lock?: { reason?: unknown }; subtitle?: unknown; summary?: unknown; value?: unknown; unit?: unknown;
};

function text(value: unknown): string[] {
	return typeof value === "string" && value.trim() ? [spokenHeldBack(value.trim())] : [];
}

function nodeTexts(node: ReactNode): string[] {
	if (typeof node === "string" || typeof node === "number") {
		return text(String(node));
	}
	if (Array.isArray(node)) {
		return (node as ReactNode[]).flatMap(nodeTexts);
	}
	if (!isValidElement<SpokenProps>(node)) {
		return [];
	}
	const {
		accessibilityLabel, subtitle, summary, children, value, unit, lock
	} = node.props;
	const label = text(accessibilityLabel);
	return label.length > 0
		? label
		: [
			...text(subtitle),
			...text(summary),
			...nodeTexts(children),
			...text(value),
			...typeof unit === "string" ? text(unitName(unit)) : [],
			...text(lock?.reason)
		];
}

/**
 * What a row shows beside its name, for a screen reader: named by its title alone, a row would keep its price, its unit and
 * the reason it is refused to those who see it.
 */
export function spokenText(...nodes: ReactNode[]): string {
	return nodes.flatMap(nodeTexts).join(", ");
}
