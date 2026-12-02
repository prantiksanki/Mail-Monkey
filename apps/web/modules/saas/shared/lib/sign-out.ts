import { authClient } from "@repo/auth/client";
import { clearClientStateOnLogout } from "@saas/shared/lib/clear-client-state";
import { config as webConfig } from "@/config";

/** Signs out, clears cached client state and goes to the logged-out page. */
export function signOutAndRedirect() {
	authClient.signOut({
		fetchOptions: {
			onSuccess: async () => {
				clearClientStateOnLogout();
				window.location.href = new URL(
					webConfig.saas.redirectAfterLogout,
					window.location.origin,
				).toString();
			},
		},
	});
}
