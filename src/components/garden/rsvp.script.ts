// The RSVP chapter of the home page invitation. Its panel is cloned afresh each time the guest
// opens the chapter, so this listens for garden.script.ts's "garden:panel" event, wires up the
// form inside, and puts back a reply already sent. Replies go to /api/rsvp with the guest's code;
// sending again changes the earlier reply.
import { contactWhatsAppHref } from "@/config/event";
import { toE164 } from "@/util/phoneNumber";
import { parseRsvpFormData, RSVP_FIELD, RSVP_HONEYPOT_FIELD, validateRsvpForm } from "@/util/rsvpForm";
import { submitRsvpFormData } from "@/util/rsvpSubmit";

type Reply = "accepted" | "declined" | null;

export function mountRsvp(root: HTMLElement): void {
  // Starts from the reply the page was served with (the form's data-reply), then follows the guest.
  let reply: Reply | undefined;

  root.addEventListener("garden:panel", (e) => {
    const { chapter, panel } = (e as CustomEvent<{ chapter: string; panel: HTMLElement }>).detail;
    if (chapter === "ask") wire(panel);
  });

  function wire(panel: HTMLElement) {
    const form = panel.querySelector<HTMLFormElement>("[data-rsvp-form]");
    if (!form) return;
    const done = panel.querySelector<HTMLElement>("[data-rsvp-done]")!;
    const declined = panel.querySelector<HTMLElement>("[data-rsvp-declined]")!;
    const formError = form.querySelector<HTMLElement>("[data-form-error]")!;
    const accept = form.querySelector<HTMLButtonElement>("[data-accept]")!;
    const decline = form.querySelector<HTMLButtonElement>("[data-decline]")!;
    reply ??= (form.dataset.reply || null) as Reply;

    const show = (state: Reply) => {
      form.hidden = state !== null;
      done.hidden = state !== "accepted";
      declined.hidden = state !== "declined";
    };
    show(reply);

    // The thank-you shows where to come: the venues of the celebrations ticked in this reply. A
    // celebration that has closed has no box, and keeps what the page was served with.
    const showVenuesFor = (data: FormData) => {
      const fields = { traditional: RSVP_FIELD.eventTraditional, white: RSVP_FIELD.eventWhite };
      for (const [celebration, field] of Object.entries(fields)) {
        if (!form.querySelector(`input[type="checkbox"][name="${field}"]`)) continue;
        for (const venue of done.querySelectorAll<HTMLElement>(`[data-venue-for="${celebration}"]`)) {
          venue.hidden = data.get(field) !== "yes";
        }
      }
    };

    // Fields that only matter for some answers.
    const country = form.querySelector<HTMLSelectElement>("[data-country]")!;
    const otherCountry = form.querySelector<HTMLElement>("[data-other-country]")!;
    country.addEventListener("change", () => { otherCountry.hidden = country.value !== "other"; });
    const plusOne = form.querySelector<HTMLInputElement>("[data-plus-one]");
    const plusOneName = form.querySelector<HTMLElement>("[data-plus-one-name]");
    plusOne?.addEventListener("change", () => { if (plusOneName) plusOneName.hidden = !plusOne.checked; });

    const clearErrors = () => {
      form.querySelectorAll<HTMLElement>("[data-error-for]").forEach((el) => { el.textContent = ""; });
      form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
      formError.hidden = true;
    };
    /** "retry" adds "if it keeps happening, message us"; "closed" is past the deadline. */
    const showError = (message: string, whatsApp: false | "retry" | "closed" = false) => {
      formError.replaceChildren(message);
      if (whatsApp) {
        const link = document.createElement("a");
        link.href = contactWhatsAppHref;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "message us on WhatsApp";
        formError.append(whatsApp === "closed" ? " If your plans have changed, " : " If it keeps happening, ", link, ".");
      }
      formError.hidden = false;
    };

    // Sends the form as a yes or a no; on success shows the matching thank-you.
    const send = async (data: FormData, answer: "accepted" | "declined", button: HTMLButtonElement) => {
      data.set("attending", answer === "accepted" ? "yes" : "no");
      const label = button.textContent;
      accept.disabled = decline.disabled = true;
      button.textContent = "Saving…";
      const saved = await submitRsvpFormData(data);
      accept.disabled = decline.disabled = false;
      button.textContent = label;

      if (saved.ok) {
        reply = answer;
        if (answer === "accepted") showVenuesFor(data);
        const first = String(data.get(RSVP_FIELD.fullName) ?? "").trim().split(/\s+/)[0];
        for (const name of panel.querySelectorAll("[data-rsvp-first]")) if (first) name.textContent = first;
        show(reply);
        panel.focus({ preventScroll: true });
        return;
      }
      if (saved.kind === "validation") return showFieldErrors(saved.fieldErrors);
      if (saved.kind === "closed") return showError(saved.message, "closed");
      showError(saved.message, "retry");
    };

    const showFieldErrors = (fieldErrors: Record<string, string>) => {
      let first: HTMLElement | null = null;
      for (const [field, message] of Object.entries(fieldErrors)) {
        const slot = form.querySelector<HTMLElement>(`[data-error-for="${field}"]`);
        const input = form.querySelector<HTMLElement>(`[name="${field}"]`);
        if (slot) slot.textContent = message;
        input?.setAttribute("aria-invalid", "true");
        first ??= input ?? slot;
      }
      if (!first) showError(Object.values(fieldErrors).join(" "));
      first?.focus();
    };

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearErrors();
      // The same checks the server makes, so mistakes show at once. Numbers typed without a
      // country code are read as Nigerian.
      const data = new FormData(form);
      const rawPhone = String(data.get(RSVP_FIELD.phone) ?? "").trim();
      const phone = toE164(rawPhone);
      if (phone) data.set(RSVP_FIELD.phone, phone);
      const checked = validateRsvpForm(parseRsvpFormData(data));
      const fieldErrors = checked.ok ? {} : { ...checked.fieldErrors };
      if (rawPhone && !phone) fieldErrors[RSVP_FIELD.phone] = "Enter a valid phone number. Start with + and the country code if it isn't Nigerian.";
      if (Object.keys(fieldErrors).length) return showFieldErrors(fieldErrors);

      await send(data, "accepted", accept);
    });

    // Only the name and the note go with a no.
    decline.addEventListener("click", () => {
      clearErrors();
      const all = new FormData(form);
      const data = new FormData();
      for (const key of ["c", RSVP_FIELD.fullName, RSVP_FIELD.messageCouple, RSVP_HONEYPOT_FIELD]) {
        data.set(key, String(all.get(key) ?? ""));
      }
      void send(data, "declined", decline);
    });
    panel.querySelectorAll("[data-rsvp-undo]").forEach((undo) =>
      undo.addEventListener("click", () => {
        reply = null;
        show(reply);
      }),
    );
  }
}
