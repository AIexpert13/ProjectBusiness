"use client";

import { FormEvent, useState } from "react";

type Props = { websiteId: string | null };
type Draft = { customer_name: string; email: string; phone: string; location: string; service_required: string; message: string; consent_to_share: boolean };
const initial: Draft = { customer_name: "", email: "", phone: "", location: "", service_required: "Industrial pallet racking", message: "", consent_to_share: false };

export default function EnquiryForm({ websiteId }: Props) {
  const [draft, setDraft] = useState<Draft>(initial);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft(current => ({ ...current, [key]: value }));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true); setError(""); setReference(""); setEmailMessage("");
    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...draft,
          website_id: websiteId,
          source: "industrial-racking-uk-website",
          source_url: window.location.href,
          consent_text_version: "industrial-racking-consent-v1",
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "We couldn't submit your enquiry. Please try again.");
      setReference(result.reference || "");
      setEmailMessage(result.notification?.message || "Your enquiry has been received.");
      setDraft(initial);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSending(false);
    }
  }

  if (reference) return (
    <div className="rack-success" role="status">
      <div className="rack-success-icon">✓</div>
      <div className="rack-eyebrow">ENQUIRY RECEIVED</div>
      <h3>Thank you. We've got your request.</h3>
      <p>Your enquiry reference is:</p>
      <strong className="rack-reference">{reference}</strong>
      <p>{emailMessage}</p>
      <p className="rack-small-print">This confirms receipt of your enquiry. It is not a booking or confirmation that a provider has accepted the work.</p>
      <button type="button" className="rack-submit" onClick={() => { setReference(""); setEmailMessage(""); }}>Send another enquiry <span>→</span></button>
    </div>
  );

  return (
    <form className="rack-form" onSubmit={submit}>
      {error && <div className="rack-form-error" role="alert">{error}</div>}
      <div className="rack-form-grid">
        <label>Your name<input required maxLength={120} autoComplete="name" value={draft.customer_name} onChange={e => update("customer_name", e.target.value)} placeholder="Full name" /></label>
        <label>Email address<input required type="email" maxLength={254} autoComplete="email" value={draft.email} onChange={e => update("email", e.target.value)} placeholder="you@example.co.uk" /></label>
        <label>Phone number <span>(optional)</span><input type="tel" maxLength={40} autoComplete="tel" value={draft.phone} onChange={e => update("phone", e.target.value)} placeholder="Contact number" /></label>
        <label>Town or postcode<input required maxLength={160} autoComplete="postal-code" value={draft.location} onChange={e => update("location", e.target.value)} placeholder="e.g. Bedford, MK42" /></label>
        <label className="rack-full">What do you need?<select value={draft.service_required} onChange={e => update("service_required", e.target.value)}><option>Industrial pallet racking</option><option>Mezzanine floor</option><option>Warehouse storage system</option><option>Racking inspection or repair</option><option>Racking relocation or modification</option><option>Other warehouse storage requirement</option></select></label>
        <label className="rack-full">Tell us about your requirements<textarea required minLength={10} maxLength={5000} rows={5} value={draft.message} onChange={e => update("message", e.target.value)} placeholder="For example: warehouse size, approximate storage capacity, new installation or existing racking, and your timescale." /></label>
      </div>
      <label className="rack-consent"><input type="checkbox" required checked={draft.consent_to_share} onChange={e => update("consent_to_share", e.target.checked)} /><span>I agree that IntentHarbour may share the details of this enquiry with a relevant independent service provider so they can contact me about my request. I understand that submitting this form does not create a booking.</span></label>
      <p className="rack-privacy"><a href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a> · <a href="/terms" target="_blank" rel="noreferrer">Terms of Use</a>. Please read how we handle your information and the terms of using this enquiry service.</p>
      <button className="rack-submit" type="submit" disabled={sending}>{sending ? "Submitting enquiry…" : "Submit enquiry"} <span>→</span></button>
      <p className="rack-privacy">Your details will be used to handle this enquiry and shared only as described above. Please do not include confidential or sensitive information.</p>
    </form>
  );
}
