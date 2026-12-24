import type { Metadata } from "next";
import { createClient } from "@supabase/supabase-js";
import EnquiryForm from "./EnquiryForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Industrial Racking Enquiry | UK",
  description: "Request information or a quote for industrial pallet racking, warehouse storage and mezzanine solutions.",
};

export default async function IndustrialRackingPage() {
  let websiteId: string | null = null;
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (url && key) {
      const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data } = await db.from("website_projects").select("id").eq("name", "Industrial Racking UK").maybeSingle();
      websiteId = data?.id || null;
    }
  } catch (error) {
    console.error("Industrial Racking website lookup failed", error);
  }

  return (
    <main className="rack-page">
      <header className="rack-nav">
        <a className="rack-brand" href="/"> <span className="rack-brand-mark">IR</span><span>Industrial Racking <small>UK</small></span></a>
        <a className="rack-nav-link" href="#enquiry">Request a quote <span>↗</span></a>
      </header>
      <section className="rack-hero">
        <div className="rack-hero-copy">
          <div className="rack-eyebrow"><span /> WAREHOUSE STORAGE & RACKING</div>
          <h1>Make more of<br /><em>your warehouse.</em></h1>
          <p>Explore industrial pallet racking, warehouse storage and mezzanine solutions. Tell us what you need and we can connect your enquiry with a relevant independent specialist.</p>
          <a className="rack-primary-link" href="#enquiry">Request a quote <span>→</span></a>
          <div className="rack-trust"><span>✓</span> Your enquiry is free and there is no obligation.</div>
        </div>
        <div className="rack-hero-visual" role="img" aria-label="Industrial warehouse racking with pallet storage">
          <div className="rack-visual-label"><b>STORAGE THAT WORKS</b><span>Plan · Configure · Grow</span></div>
        </div>
      </section>
      <section className="rack-services">
        <div><span>01 / PALLET STORAGE</span><h2>Industrial pallet racking</h2><p>Storage systems designed around your stock, space and handling requirements.</p></div>
        <div><span>02 / EXTRA SPACE</span><h2>Mezzanine floors</h2><p>Make better use of available warehouse height and floor space.</p></div>
        <div><span>03 / SYSTEM DESIGN</span><h2>Warehouse solutions</h2><p>Discuss new installations, extensions, reconfiguration or replacement.</p></div>
      </section>
      <section className="rack-enquiry-section" id="enquiry">
        <div className="rack-enquiry-intro">
          <div className="rack-eyebrow">TELL US WHAT YOU NEED</div>
          <h2>Let's find the<br /><em>right solution.</em></h2>
          <p>Complete the form and your enquiry will be reviewed for a suitable independent provider. Please include as much detail as you can.</p>
          <div className="rack-promise"><b>What happens next?</b><p>We acknowledge your enquiry by email. If you agree to sharing your details, a relevant provider may contact you directly to discuss your requirements.</p></div>
        </div>
        <EnquiryForm websiteId={websiteId} />
      </section>
      <footer className="rack-footer"><a className="rack-brand" href="/"><span className="rack-brand-mark">IR</span><span>Industrial Racking <small>UK</small></span></a><span>Independent specialists · UK enquiries</span><a href="/">Powered by IntentHarbour</a></footer>
    </main>
  );
}
