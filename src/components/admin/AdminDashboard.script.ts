import { invitationCard, inviteMessage, whatsAppHref } from "@/data/shareInvite";
import { inviteLink, type InviteKind } from "@/util/inviteLinks";

/** Sends a JSON request to an admin API. Reloads when the sign-in has expired. */
const sendJson = async (
	url: string,
	method: string,
	payload: unknown,
): Promise<{ ok: boolean; body: Record<string, unknown> | null }> => {
	const response = await fetch(url, {
		method,
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(payload),
	});
	if (response.status === 401) {
		window.location.reload();
		return new Promise(() => {});
	}
	const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
	return { ok: response.ok && body?.ok === true, body };
};

const mountTabs = (root: HTMLElement): void => {
	const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
	const select = (tab: HTMLButtonElement, focus = false) => {
		for (const t of tabs) {
			const on = t === tab;
			t.setAttribute("aria-selected", String(on));
			t.tabIndex = on ? 0 : -1;
			const panel = root.querySelector<HTMLElement>(`#${t.getAttribute("aria-controls")}`);
			if (panel) panel.hidden = !on;
		}
		if (focus) tab.focus();
	};
	for (const [i, tab] of tabs.entries()) {
		tab.addEventListener("click", () => select(tab));
		tab.addEventListener("keydown", (e) => {
			const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
			if (!step) return;
			e.preventDefault();
			select(tabs[(i + step + tabs.length) % tabs.length], true);
		});
	}
};

const syncButtons = (item: HTMLElement): void => {
	for (const btn of item.querySelectorAll<HTMLButtonElement>("[data-set-status]")) {
		btn.disabled = btn.dataset.setStatus === item.dataset.status;
	}
};

const mountStatusButtons = (root: HTMLElement): void => {
	for (const item of root.querySelectorAll<HTMLElement>("[data-signup-id]")) {
		syncButtons(item);
		const label = item.querySelector<HTMLElement>("[data-status-label]");

		for (const btn of item.querySelectorAll<HTMLButtonElement>("[data-set-status]")) {
			btn.addEventListener("click", async () => {
				const status = btn.dataset.setStatus;
				if (!status || !label) return;
				const previous = label.textContent;
				label.textContent = "Saving…";
				for (const b of item.querySelectorAll<HTMLButtonElement>("[data-set-status]")) b.disabled = true;

				try {
					const { ok, body } = await sendJson("/api/admin/status", "POST", { id: item.dataset.signupId, status });
					if (!ok) throw new Error(String(body?.message ?? "failed"));
					item.dataset.status = status;
					label.textContent = status;
				} catch {
					label.textContent = previous;
					window.alert("Couldn't save that. Please try again.");
				} finally {
					syncButtons(item);
				}
			});
		}
	}
};

/** Fills (or empties) a ShareButtons group for one personal link. */
const fillShareButtons = (group: Element | null, message: string, link: string): void => {
	if (!group) return;
	const [copyMessage, copyLink] = group.querySelectorAll<HTMLButtonElement>("[data-copy-value]");
	const whatsApp = group.querySelector<HTMLAnchorElement>("[data-whatsapp]");
	const shareCard = group.querySelector<HTMLButtonElement>("[data-share-card]");
	const empty = !message;
	if (copyMessage) copyMessage.dataset.copyValue = message;
	if (copyLink) copyLink.dataset.copyValue = link;
	if (shareCard) shareCard.dataset.shareText = message;
	for (const button of [copyMessage, copyLink, shareCard]) if (button) button.disabled = empty;
	if (whatsApp) {
		whatsApp.href = empty ? "#" : whatsAppHref(message);
		if (empty) whatsApp.setAttribute("aria-disabled", "true");
		else whatsApp.removeAttribute("aria-disabled");
	}
};

/**
 * The invitation card as a file, fetched up front: browsers only allow
 * navigator.share straight after a tap, so it can't wait for a download then.
 */
let invitationFile: File | null = null;

/** Copy and Share card buttons in every ShareButtons group (including inside the dialogs). */
const mountShareButtons = (root: HTMLElement): void => {
	root.addEventListener("click", async (e) => {
		const copy = (e.target as Element).closest<HTMLButtonElement>("[data-copy-value]");
		if (copy && !copy.disabled) {
			const value = copy.dataset.copyValue ?? "";
			const label = copy.textContent;
			try {
				await navigator.clipboard.writeText(value);
				copy.textContent = "Copied";
				window.setTimeout(() => (copy.textContent = label), 2000);
			} catch {
				window.prompt("Copy this:", value);
			}
			return;
		}

		const share = (e.target as Element).closest<HTMLButtonElement>("[data-share-card]");
		if (share && !share.disabled && invitationFile) {
			const text = share.dataset.shareText ?? "";
			try {
				await navigator.share({ files: [invitationFile], text });
			} catch (err) {
				// Closing the share sheet isn't an error; anything else falls back to WhatsApp text.
				if ((err as DOMException)?.name !== "AbortError") window.open(whatsAppHref(text), "_blank", "noopener");
			}
		}
	});

	// Offer "Share card" only where pictures can be shared (mostly phones).
	if (typeof navigator.canShare !== "function") return;
	void fetch(invitationCard.src)
		.then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
		.then((blob) => {
			const file = new File([blob], invitationCard.fileName, { type: blob.type || "image/jpeg" });
			if (!navigator.canShare({ files: [file], text: "" })) return;
			invitationFile = file;
			for (const button of root.querySelectorAll<HTMLButtonElement>("[data-share-card]")) button.hidden = false;
		})
		.catch(() => {
			// No card, no Share button: Copy and WhatsApp still work.
		});
};

type GuestRow = {
	id: string;
	name: string;
	category: string;
	plusOne: number;
	asoebi: boolean;
	groomsmen: boolean;
	code: string;
};

const guestOf = (item: HTMLElement): GuestRow => JSON.parse(item.dataset.guest ?? "{}") as GuestRow;

/** "Add guest" and each guest's "Edit": one dialog. After adding, it shows their links to send. */
const mountGuestDialog = (root: HTMLElement): void => {
	const dialog = root.querySelector<HTMLDialogElement>("[data-guest-dialog]");
	const form = dialog?.querySelector<HTMLFormElement>("[data-guest-form]");
	const result = dialog?.querySelector<HTMLElement>("[data-guest-result]");
	const error = dialog?.querySelector<HTMLElement>("[data-guest-error]");
	const submit = dialog?.querySelector<HTMLButtonElement>("[data-guest-submit]");
	const added = dialog?.querySelector<HTMLElement>("[data-guest-added]");
	const title = dialog?.querySelector<HTMLElement>("[data-guest-title]");
	if (!dialog || !form || !result || !error || !submit || !added || !title) return;
	const field = <T extends HTMLElement = HTMLInputElement>(name: string) => form.querySelector<T>(`[name="${name}"]`)!;

	// After a change, reload on close so the list shows it.
	let changed = false;
	dialog.addEventListener("close", () => {
		if (changed) window.location.reload();
	});

	const showForm = (guest?: GuestRow) => {
		form.reset();
		field("id").value = guest?.id ?? "";
		if (guest) {
			field("name").value = guest.name;
			field<HTMLSelectElement>("category").value = guest.category;
			field("plusOne").value = String(guest.plusOne);
			field("asoebi").checked = guest.asoebi;
			field("groomsmen").checked = guest.groomsmen;
		}
		title.textContent = guest ? `Edit ${guest.name}` : "Add a guest";
		submit.textContent = guest ? "Save changes" : "Add and get link";
		form.hidden = false;
		result.hidden = true;
		error.hidden = true;
	};
	const open = (guest?: GuestRow) => {
		showForm(guest);
		dialog.showModal();
		field("name").focus();
	};

	root.querySelector("[data-open-guest]")?.addEventListener("click", () => open());
	root.addEventListener("click", (e) => {
		const edit = (e.target as Element).closest("[data-edit-guest]");
		const item = edit?.closest<HTMLElement>("[data-guest]");
		if (item) open(guestOf(item));
	});
	dialog.querySelector("[data-guest-again]")?.addEventListener("click", () => {
		showForm();
		field("name").focus();
	});
	dialog.querySelector("[data-close-dialog]")?.addEventListener("click", () => dialog.close());
	dialog.addEventListener("click", (e) => {
		if (e.target === dialog) dialog.close();
	});

	for (const output of dialog.querySelectorAll<HTMLInputElement>("[data-link-output]")) {
		output.addEventListener("focus", () => output.select());
	}

	form.addEventListener("submit", async (e) => {
		e.preventDefault();
		error.hidden = true;
		const data = new FormData(form);
		const id = String(data.get("id") ?? "");
		const payload = {
			id: id || undefined,
			name: String(data.get("name") ?? ""),
			category: String(data.get("category") ?? ""),
			plusOne: Number(data.get("plusOne") || 0),
			asoebi: data.get("asoebi") === "on",
			groomsmen: data.get("groomsmen") === "on",
		};

		const label = submit.textContent;
		submit.disabled = true;
		submit.textContent = "Saving…";
		try {
			const { ok, body } = await sendJson("/api/admin/guest", id ? "PATCH" : "POST", payload);
			if (!ok || !body?.code) {
				error.textContent = String(body?.message ?? "Couldn't save. Try again.");
				error.hidden = false;
				return;
			}
			changed = true;
			if (id) {
				dialog.close();
				return;
			}

			const name = String(body.name ?? payload.name);
			const code = String(body.code);
			added.textContent = `${name} is on the guest list. Send them their link:`;
			for (const block of dialog.querySelectorAll<HTMLElement>("[data-invite-link]")) {
				const kind = block.dataset.inviteLink as InviteKind;
				block.hidden = kind !== "invite" && !payload[kind];
				if (block.hidden) continue;
				const link = inviteLink(window.location.origin, kind, name, code);
				const output = block.querySelector<HTMLInputElement>("[data-link-output]");
				if (output) output.value = link;
				fillShareButtons(block.querySelector("[data-share-buttons]"), inviteMessage(kind, name, link), link);
			}
			form.hidden = true;
			result.hidden = false;
		} catch {
			error.textContent = "Couldn't reach the server. Check your connection and try again.";
			error.hidden = false;
		} finally {
			submit.disabled = false;
			submit.textContent = label;
		}
	});
};

/** Each guest's "Remove". */
const mountRemoveButtons = (root: HTMLElement): void => {
	root.addEventListener("click", async (e) => {
		const btn = (e.target as Element).closest<HTMLButtonElement>("[data-remove-guest]");
		const item = btn?.closest<HTMLElement>("[data-guest]");
		if (!btn || !item) return;
		const guest = guestOf(item);
		const sure = window.confirm(
			`Remove ${guest.name} from the guest list? Their links will stop working. Any RSVP they sent is kept.`,
		);
		if (!sure) return;
		btn.disabled = true;
		try {
			const { ok } = await sendJson("/api/admin/guest", "DELETE", { id: guest.id });
			if (!ok) throw new Error("failed");
			item.remove();
		} catch {
			btn.disabled = false;
			window.alert("Couldn't remove them. Please try again.");
		}
	});
};

/** Search box and reply filter over the guest list. */
const mountGuestFilter = (root: HTMLElement): void => {
	const search = root.querySelector<HTMLInputElement>("[data-guest-search]");
	const filter = root.querySelector<HTMLSelectElement>("[data-guest-filter]");
	const none = root.querySelector<HTMLElement>("[data-guest-none]");
	if (!search || !filter) return;
	const apply = () => {
		const q = search.value.trim().toLowerCase();
		let shown = 0;
		for (const item of root.querySelectorAll<HTMLElement>("[data-guest]")) {
			const match =
				(!q || (item.dataset.search ?? "").includes(q)) &&
				(filter.value === "all" || item.dataset.reply === filter.value);
			item.hidden = !match;
			if (match) shown++;
		}
		if (none) none.hidden = shown > 0;
	};
	search.addEventListener("input", apply);
	filter.addEventListener("change", apply);
};

export const mountAdminDashboard = (): void => {
	const root = document.querySelector<HTMLElement>("[data-admin-dashboard]");
	if (!root) return;
	mountTabs(root);
	mountStatusButtons(root);
	mountGuestDialog(root);
	mountRemoveButtons(root);
	mountGuestFilter(root);
	mountShareButtons(root);
};
