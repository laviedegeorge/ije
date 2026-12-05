import { coupleNames, isPageEnabled, type PageKey } from "@/config/event";

/** Shared nav + routes for Header and static pages */
export const siteTitleSuffix = coupleNames;
export const defaultPageDescription = `${siteTitleSuffix} · Wedding details coming soon.`;

export type NavTopLink = {
	kind: "link";
	href: string;
	label: string;
	target: "_self" | "_blank";
};

type NavEntry = NavTopLink & { page: PageKey };

const allNavItems: NavEntry[] = [
	{
		kind: "link",
		label: "Schedule",
		href: "/schedule",
		target: "_self",
		page: "schedule",
	},
	{
		kind: "link",
		label: "Travel",
		href: "/travel",
		target: "_self",
		page: "travel",
	},
	{
		kind: "link",
		label: "Registry",
		href: "/registry",
		target: "_self",
		page: "registry",
	},
	{
		kind: "link",
		label: "FAQs",
		href: "/faq",
		target: "_self",
		page: "faq",
	},
	{
		kind: "link",
		label: "Things to Do",
		href: "/things-to-do",
		target: "_self",
		page: "thingsToDo",
	},
	// Asoebi and Join are reached through personal links (?n=name), not the nav.
];

/** Nav links, minus pages switched off in `src/config/event.ts`. */
export const navItems: NavTopLink[] = allNavItems
	.filter(({ page }) => isPageEnabled(page))
	.map(({ page: _page, ...link }) => link);

export function navHref(path: string, slug: string): string {
	return `${path.replace(/\/$/, "")}/${slug}`;
}
