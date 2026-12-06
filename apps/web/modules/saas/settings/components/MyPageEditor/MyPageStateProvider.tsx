"use client";

import { createContext, type PropsWithChildren, useContext } from "react";

import { type MyPageState, useMyPageState } from "./useMyPageState";

const MyPageStateContext = createContext<MyPageState | null>(null);

/**
 * One editor state for all My Page tabs (Profile, Links, Booking, Design):
 * mounted by the my-page layout, so switching tabs keeps unsaved edits and
 * the preview, and one Save stores everything.
 */
export function MyPageStateProvider({ children }: PropsWithChildren) {
	const state = useMyPageState();

	return (
		<MyPageStateContext.Provider value={state}>
			{children}
		</MyPageStateContext.Provider>
	);
}

export function useMyPageEditor(): MyPageState {
	const state = useContext(MyPageStateContext);
	if (!state) {
		throw new Error(
			"useMyPageEditor must be used within MyPageStateProvider",
		);
	}
	return state;
}
