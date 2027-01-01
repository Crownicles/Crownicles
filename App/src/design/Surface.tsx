import {
	createContext, ReactNode, useContext
} from "react";

/**
 * What a block is laid on. A page and a sheet already keep their content off the edges, so a block starts
 * where their titles do; a card runs to its own edges, and each block inside brings its margin.
 */
export const SURFACES = {
	PAGE: "page", SHEET: "sheet", CARD: "card"
} as const;
export type Surface = typeof SURFACES[keyof typeof SURFACES];

const SurfaceContext = createContext<Surface>(SURFACES.PAGE);

export function SurfaceProvider({
	surface, children
}: {
	surface: Surface; children: ReactNode;
}): ReactNode {
	return <SurfaceContext.Provider value={surface}>{children}</SurfaceContext.Provider>;
}

export function useSurface(): Surface {
	return useContext(SurfaceContext);
}
