"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "@/components/icons";

type RSVPModalProps = {
  date: string;
  invitationCode?: string;
  copy: {
    cta: string; dialogAria: string; title: string; closeAria: string;
    successTitle: string; successBody: string; close: string;
    invitationFor: string; loading: string; missingInvitation: string;
    invalidInvitation: string; submitError: string; submitting: string;
    guestLimitError: string; guestName: string; guestNamePlaceholder: string;
    guestCount: string; attendance: string; attending: string; notAttending: string;
    hasChildren: string; childrenCount: string; childName: string;
    childNamePlaceholder: string; childAge: string; needsRoom: string;
    yes: string; no: string; optionalMessage: string; messagePlaceholder: string;
    submit: string; errorTitle: string; attendanceError: string;
    guestNameError: string; hasChildrenError: string; childrenDetailsError: string;
    needsRoomError: string;
  };
};

type ChildDetails = { name: string; age: number };
type InvitationPayload = {
  invitation: string;
  language: string;
  maxGuests: number;
  response: {
    status: "pending" | "accepted" | "declined";
    adultNames: string[];
    children: ChildDetails[];
    needsRoom: boolean | null;
    message: string;
  };
};

type FormErrors = {
  attendance?: string; guestNames?: string; hasChildren?: string;
  childrenDetails?: string; guestLimit?: string; needsRoom?: string; submit?: string;
};

export function RSVPModal({ date, invitationCode, copy }: RSVPModalProps) {
  const [open, setOpen] = useState(Boolean(invitationCode));
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(Boolean(invitationCode));
  const [loadError, setLoadError] = useState<string>();
  const [invitation, setInvitation] = useState<InvitationPayload>();
  const [attendance, setAttendance] = useState<"yes" | "no" | "">("");
  const [adultCount, setAdultCount] = useState(1);
  const [hasChildren, setHasChildren] = useState<"yes" | "no" | "">("");
  const [childrenCount, setChildrenCount] = useState(1);
  const [errors, setErrors] = useState<FormErrors>({});
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    if (!invitationCode) return;

    const controller = new AbortController();
    let active = true;
    fetch(`/api/rsvp/${encodeURIComponent(invitationCode)}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("invalid_invitation");
        return (await response.json()) as InvitationPayload;
      })
      .then((payload) => {
        if (!active) return;
        const existing = payload.response;
        setInvitation(payload);
        setAttendance(existing.status === "accepted" ? "yes" : existing.status === "declined" ? "no" : "");
        setAdultCount(Math.max(1, existing.adultNames.length));
        setHasChildren(existing.status === "pending" ? "" : existing.children.length ? "yes" : "no");
        setChildrenCount(Math.max(1, existing.children.length));
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        if (!active) return;
        setLoadError(copy.invalidInvitation);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => {
      active = false;
      controller.abort();
    };
  }, [copy.invalidInvitation, copy.missingInvitation, invitationCode, open]);

  useEffect(() => {
    if (!open) return;
    const body = document.body;
    const scrollPosition = window.scrollY;
    const previousStyles = { position: body.style.position, top: body.style.top, width: body.style.width };
    body.classList.add("modal-open");
    body.style.position = "fixed";
    body.style.top = `-${scrollPosition}px`;
    body.style.width = "100%";
    const focusTimer = window.setTimeout(() => closeButtonRef.current?.focus(), 80);
    return () => {
      window.clearTimeout(focusTimer);
      body.classList.remove("modal-open");
      body.style.position = previousStyles.position;
      body.style.top = previousStyles.top;
      body.style.width = previousStyles.width;
      window.scrollTo(0, scrollPosition);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") closeModal(); };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  function focusFirstError(nextErrors: FormErrors, guestIndex: number, childIndex: number) {
    window.requestAnimationFrame(() => {
      const selector = nextErrors.attendance ? '[name="attendance"]'
        : nextErrors.guestNames ? `[name="guestName${guestIndex + 1}"]`
        : nextErrors.hasChildren ? '[name="hasChildren"]'
        : nextErrors.childrenDetails ? `[name="childName${childIndex + 1}"]`
        : nextErrors.guestLimit ? '[name="guestCount"]'
        : nextErrors.needsRoom ? '[name="needsRoom"]' : undefined;
      const field = selector ? formRef.current?.querySelector<HTMLElement>(selector) : undefined;
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!invitationCode || !invitation || submitting) return;
    const formData = new FormData(event.currentTarget);
    const response = String(formData.get("attendance") ?? "");
    const childrenResponse = String(formData.get("hasChildren") ?? "");
    const adultNames = Array.from({ length: adultCount }, (_, index) => String(formData.get(`guestName${index + 1}`) ?? "").trim());
    const children = Array.from({ length: childrenCount }, (_, index) => ({
      name: String(formData.get(`childName${index + 1}`) ?? "").trim(),
      age: Number(formData.get(`childAge${index + 1}`)),
    }));
    const missingGuestIndex = adultNames.findIndex((name) => !name);
    const missingChildIndex = children.findIndex((child) => !child.name || !Number.isInteger(child.age) || child.age < 0 || child.age > 17);
    const nextErrors: FormErrors = {};

    if (!response) nextErrors.attendance = copy.attendanceError;
    if (response === "yes") {
      if (missingGuestIndex >= 0) nextErrors.guestNames = copy.guestNameError;
      if (!childrenResponse) nextErrors.hasChildren = copy.hasChildrenError;
      if (childrenResponse === "yes" && missingChildIndex >= 0) nextErrors.childrenDetails = copy.childrenDetailsError;
      const submittedChildren = childrenResponse === "yes" ? children : [];
      if (adultNames.length + submittedChildren.length > invitation.maxGuests) {
        nextErrors.guestLimit = copy.guestLimitError.replace("{maxGuests}", String(invitation.maxGuests));
      }
      if (!formData.get("needsRoom")) nextErrors.needsRoom = copy.needsRoomError;
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      focusFirstError(nextErrors, Math.max(0, missingGuestIndex), Math.max(0, missingChildIndex));
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const apiResponse = await fetch(`/api/rsvp/${encodeURIComponent(invitationCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attending: response === "yes",
          adultNames: response === "yes" ? adultNames : [],
          children: response === "yes" && childrenResponse === "yes" ? children : [],
          needsRoom: response === "yes" ? formData.get("needsRoom") === "yes" : null,
          message: String(formData.get("message") ?? "").trim(),
        }),
      });
      const result = (await apiResponse.json()) as { error?: string; maxGuests?: number };
      if (!apiResponse.ok) {
        const message = result.error === "guest_limit_exceeded"
          ? copy.guestLimitError.replace("{maxGuests}", String(result.maxGuests ?? invitation.maxGuests))
          : copy.submitError;
        setErrors({ submit: message });
        return;
      }
      setSubmitted(true);
    } catch {
      setErrors({ submit: copy.submitError });
    } finally {
      setSubmitting(false);
    }
  }

  function closeModal() {
    setOpen(false);
    window.setTimeout(() => {
      setSubmitted(false); setLoading(false); setLoadError(undefined); setInvitation(undefined);
      setErrors({}); setAttendance(""); setAdultCount(1); setHasChildren(""); setChildrenCount(1);
      triggerRef.current?.focus();
    }, 200);
  }

  function openModal() {
    setLoadError(undefined);
    setLoading(Boolean(invitationCode));
    setOpen(true);
  }

  const errorMessages = Object.values(errors);
  const existing = invitation?.response;
  const visibleLoadError = loadError ?? (!invitationCode ? copy.missingInvitation : undefined);

  if (!invitationCode) {
    return (
      <div className="mx-auto max-w-lg border border-[var(--line)] bg-white/35 px-5 py-5 text-center sm:px-7">
        <p className="text-sm leading-7 text-[var(--muted)]">{copy.missingInvitation}</p>
      </div>
    );
  }

  return (
    <>
      <button className="focus-ring inline-flex min-h-14 items-center justify-center bg-[var(--sage-dark)] px-10 text-xs font-semibold uppercase tracking-[0.22em] text-white transition-colors hover:bg-[var(--charcoal)]" onClick={openModal} ref={triggerRef} type="button">{copy.cta}</button>
      {open && typeof document !== "undefined" ? createPortal(
        <div aria-label={copy.dialogAria} aria-modal="true" className="fixed inset-0 z-[100] flex items-end justify-center overflow-hidden bg-[rgba(31,30,27,0.62)] backdrop-blur-sm sm:items-center sm:p-6" role="dialog" style={{ animation: "fade-in 200ms ease both" }}>
          <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[var(--paper)] sm:h-[calc(100dvh-3rem)] sm:max-h-[52rem] sm:max-w-2xl" style={{ animation: "modal-in 320ms cubic-bezier(0.22,1,0.36,1) both" }}>
            <header className="flex shrink-0 items-start justify-between gap-5 border-b border-[var(--line)] bg-[var(--paper)] px-5 py-4 sm:px-8 sm:py-5">
              <div className="min-w-0"><p className="eyebrow mb-1.5">{date}</p><h2 className="font-serif text-3xl leading-tight tracking-[-0.04em] sm:text-4xl">{copy.title}</h2></div>
              <button aria-label={copy.closeAria} className="focus-ring -mr-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-black/5" onClick={closeModal} ref={closeButtonRef} type="button"><CloseIcon /></button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-6 [-webkit-overflow-scrolling:touch] sm:px-8 sm:py-7">
              {loading ? <p aria-live="polite" className="py-16 text-center text-sm text-[var(--muted)]">{copy.loading}</p>
              : visibleLoadError ? <div className="flex min-h-[50dvh] flex-col items-center justify-center text-center sm:min-h-80"><p className="max-w-sm text-sm leading-7 text-[var(--muted)]">{visibleLoadError}</p><button className="focus-ring mt-7 border-b border-current pb-1 text-xs font-semibold uppercase tracking-[0.2em]" onClick={closeModal} type="button">{copy.close}</button></div>
              : submitted ? <div className="flex min-h-[60dvh] flex-col items-center justify-center py-10 text-center sm:min-h-[24rem]"><div className="mb-7 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--sage)] text-2xl text-white">✓</div><h3 className="font-serif text-balance text-4xl leading-tight tracking-[-0.035em] sm:text-5xl">{copy.successTitle}</h3><p className="mt-5 max-w-sm text-sm leading-7 text-[var(--muted)]">{copy.successBody}</p><button className="focus-ring mt-8 border-b border-current pb-1 text-xs font-semibold uppercase tracking-[0.2em]" onClick={closeModal} type="button">{copy.close}</button></div>
              : invitation ? (
                <form className="space-y-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]" noValidate onChange={() => { if (errorMessages.length) setErrors({}); }} onSubmit={handleSubmit} ref={formRef}>
                  <p className="border-l-2 border-[var(--sage-dark)] bg-[rgba(83,96,78,0.07)] px-4 py-3.5 text-sm text-[var(--muted)]">{copy.invitationFor} <strong className="font-semibold text-[var(--charcoal)]">{invitation.invitation}</strong></p>
                  {errorMessages.length ? <div aria-live="polite" className="border-l-2 border-[var(--sage-dark)] bg-[rgba(83,96,78,0.08)] px-4 py-3" role="alert"><p className="text-sm font-semibold text-[var(--charcoal)]">{copy.errorTitle}</p><ul className="mt-1 space-y-1 text-sm leading-6 text-[var(--muted)]">{errorMessages.map((message) => <li key={message}>{message}</li>)}</ul></div> : null}
                  <fieldset aria-invalid={Boolean(errors.attendance)} className="border border-[var(--line)] bg-white/35 p-5 sm:p-6"><legend className="px-2 text-[0.7rem] font-semibold uppercase tracking-[0.16em]">{copy.attendance}</legend><div className="grid grid-cols-2 gap-3">{[{ label: copy.attending, value: "yes" }, { label: copy.notAttending, value: "no" }].map((option) => <label className="cursor-pointer" key={option.value}><input checked={attendance === option.value} className="peer sr-only" name="attendance" onChange={() => setAttendance(option.value as "yes" | "no")} type="radio" value={option.value} /><span className={`flex min-h-12 items-center justify-center border px-3 text-center text-sm transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--sage-dark)] peer-checked:border-[var(--sage-dark)] peer-checked:bg-[var(--sage-dark)] peer-checked:text-white ${errors.attendance ? "border-[#8b4f49]" : "border-[var(--line)]"}`}>{option.label}</span></label>)}</div></fieldset>
                  {attendance === "yes" ? <div className="space-y-6 border border-[var(--line)] bg-white/35 p-5 sm:p-6">
                    <label className="block"><span className="mb-2 block text-[0.7rem] font-semibold uppercase tracking-[0.16em]">{copy.guestCount}</span><input className="w-28 border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-base transition-colors focus-visible:border-[var(--sage-dark)] focus-visible:outline-none" inputMode="numeric" max={invitation.maxGuests} min={1} name="guestCount" onChange={(event) => { const count = Number(event.currentTarget.value); if (Number.isFinite(count)) setAdultCount(Math.min(invitation.maxGuests, Math.max(1, count))); }} type="number" value={adultCount} /></label>
                    <div className="grid gap-5 sm:grid-cols-2">{Array.from({ length: adultCount }, (_, index) => <label className="block" key={index}><span className="mb-2 block text-[0.7rem] font-semibold uppercase tracking-[0.16em]">{copy.guestName} {index + 1}</span><input aria-invalid={Boolean(errors.guestNames)} autoComplete="name" className={`w-full border-0 border-b bg-transparent px-0 py-3 text-base transition-colors focus-visible:outline-none focus-visible:border-[var(--sage-dark)] ${errors.guestNames ? "border-[#8b4f49]" : "border-[var(--line)]"}`} defaultValue={existing?.adultNames[index] ?? ""} name={`guestName${index + 1}`} placeholder={copy.guestNamePlaceholder} type="text" /></label>)}</div>
                    <fieldset aria-invalid={Boolean(errors.hasChildren)} className="border-t border-[var(--line)] pt-6"><legend className="mb-3 text-[0.7rem] font-semibold uppercase tracking-[0.16em]">{copy.hasChildren}</legend><div className="grid grid-cols-2 gap-3">{[{ label: copy.yes, value: "yes" }, { label: copy.no, value: "no" }].map((option) => <label className="cursor-pointer" key={option.value}><input checked={hasChildren === option.value} className="peer sr-only" name="hasChildren" onChange={() => setHasChildren(option.value as "yes" | "no")} type="radio" value={option.value} /><span className={`flex min-h-12 items-center justify-center border text-sm transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--sage-dark)] peer-checked:border-[var(--sage-dark)] peer-checked:bg-[var(--sage-dark)] peer-checked:text-white ${errors.hasChildren ? "border-[#8b4f49]" : "border-[var(--line)]"}`}>{option.label}</span></label>)}</div></fieldset>
                    {hasChildren === "yes" ? <div className="space-y-5 border-l-2 border-[var(--sage-dark)] bg-[rgba(83,96,78,0.06)] p-4 sm:p-5"><label className="block"><span className="mb-2 block text-[0.7rem] font-semibold uppercase tracking-[0.16em]">{copy.childrenCount}</span><input className="w-28 border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-base transition-colors focus-visible:border-[var(--sage-dark)] focus-visible:outline-none" inputMode="numeric" max={invitation.maxGuests} min={1} name="childrenCount" onChange={(event) => { const count = Number(event.currentTarget.value); if (Number.isFinite(count)) setChildrenCount(Math.min(invitation.maxGuests, Math.max(1, count))); }} type="number" value={childrenCount} /></label>{Array.from({ length: childrenCount }, (_, index) => <div className="grid gap-4 sm:grid-cols-[1fr_8rem]" key={index}><label className="block"><span className="mb-2 block text-[0.7rem] font-semibold uppercase tracking-[0.16em]">{copy.childName} {index + 1}</span><input aria-invalid={Boolean(errors.childrenDetails)} className={`w-full border-0 border-b bg-transparent px-0 py-3 text-base transition-colors focus-visible:outline-none focus-visible:border-[var(--sage-dark)] ${errors.childrenDetails ? "border-[#8b4f49]" : "border-[var(--line)]"}`} defaultValue={existing?.children[index]?.name ?? ""} name={`childName${index + 1}`} placeholder={copy.childNamePlaceholder} type="text" /></label><label className="block"><span className="mb-2 block text-[0.7rem] font-semibold uppercase tracking-[0.16em]">{copy.childAge}</span><input aria-invalid={Boolean(errors.childrenDetails)} className={`w-full border-0 border-b bg-transparent px-0 py-3 text-base transition-colors focus-visible:outline-none focus-visible:border-[var(--sage-dark)] ${errors.childrenDetails ? "border-[#8b4f49]" : "border-[var(--line)]"}`} defaultValue={existing?.children[index]?.age} inputMode="numeric" max={17} min={0} name={`childAge${index + 1}`} type="number" /></label></div>)}</div> : null}
                    <fieldset aria-invalid={Boolean(errors.needsRoom)} className="border-t border-[var(--line)] pt-6"><legend className="mb-3 text-[0.7rem] font-semibold uppercase tracking-[0.16em]">{copy.needsRoom}</legend><div className="grid grid-cols-2 gap-3">{[{ label: copy.yes, value: "yes" }, { label: copy.no, value: "no" }].map((option) => <label className="cursor-pointer" key={option.value}><input className="peer sr-only" defaultChecked={existing?.needsRoom === (option.value === "yes")} name="needsRoom" type="radio" value={option.value} /><span className={`flex min-h-12 items-center justify-center border text-sm transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--sage-dark)] peer-checked:border-[var(--sage-dark)] peer-checked:bg-[var(--sage-dark)] peer-checked:text-white ${errors.needsRoom ? "border-[#8b4f49]" : "border-[var(--line)]"}`}>{option.label}</span></label>)}</div></fieldset>
                  </div> : null}
                  <label className="block border border-[var(--line)] bg-white/35 p-5 sm:p-6"><span className="mb-3 block text-[0.7rem] font-semibold uppercase tracking-[0.16em]">{copy.optionalMessage}</span><textarea className="min-h-24 w-full resize-y border border-[var(--line)] bg-[var(--paper)] p-4 transition-colors focus-visible:border-[var(--sage-dark)] focus-visible:outline-none" defaultValue={existing?.message ?? ""} maxLength={1000} name="message" placeholder={copy.messagePlaceholder} /></label>
                  <button className="focus-ring min-h-14 w-full bg-[var(--sage-dark)] px-8 text-xs font-semibold uppercase tracking-[0.2em] text-white transition-colors hover:bg-[var(--charcoal)] disabled:cursor-wait disabled:opacity-60" disabled={submitting} type="submit">{submitting ? copy.submitting : copy.submit}</button>
                </form>
              ) : null}
            </div>
          </div>
        </div>, document.body) : null}
    </>
  );
}
