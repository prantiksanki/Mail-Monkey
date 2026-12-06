/**
 * Whether a page belongs to a section with more than one sub page. Only those
 * sections get the second sidebar; the others show just the icon rail.
 */
export function hasSubPages(pathname: string): boolean {
	if (pathname.startsWith("/app/rules/assistant")) {
		return false;
	}
	return [
		"/app/mailboxes",
		"/app/bookings",
		"/app/rules",
		"/app/activity",
		"/app/settings",
		"/app/admin",
	].some((prefix) => pathname.startsWith(prefix));
}
