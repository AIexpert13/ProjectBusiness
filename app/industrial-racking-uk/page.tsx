import type { Metadata } from "next";
import { createClient } from "@supabase/supabase-js";
import EnquiryForm from "./EnquiryForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Industrial Pallet Racking & Mezzanine Floors | UK",
  description:
    "Submit a free enquiry about industrial pallet racking, warehouse storage systems or mezzanine floors. Provider availability depends on your location and requirements.",
  alternates: {
    canonical: "https://intentharbour.vercel.app/industrial-racking-uk",
  },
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

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": "https://intentharbour.vercel.app/#organization",
        "name": "IntentHarbour",
        "url": "https://intentharbour.vercel.app/"
      },
      {
        "@type": "WebSite",
        "@id": "https://intentharbour.vercel.app/#website",
        "url": "https://intentharbour.vercel.app/",
        "name": "IntentHarbour",
        "publisher": { "@id": "https://intentharbour.vercel.app/#organization" }
      },
      {
        "@type": "WebPage",
        "@id": "https://intentharbour.vercel.app/industrial-racking-uk#webpage",
        "url": "https://intentharbour.vercel.app/industrial-racking-uk",
        "name": "Industrial Pallet Racking & Mezzanine Floors | UK",
        "description": "Submit a free enquiry about industrial pallet racking, warehouse storage systems or mezzanine floors. Provider availability depends on your location and requirements.",
        "isPartOf": { "@id": "https://intentharbour.vercel.app/#website" },
        "publisher": { "@id": "https://intentharbour.vercel.app/#organization" },
        "about": [
          { "@type": "Thing", "name": "Industrial pallet racking" },
          { "@type": "Thing", "name": "Mezzanine floors" },
          { "@type": "Thing", "name": "Warehouse storage systems" }
        ],
        "mainEntity": {
          "@type": "Service",
          "name": "Enquiry matching for industrial racking and warehouse storage",
          "serviceType": "Enquiry handling and referral to a relevant independent provider for pallet racking, mezzanine floors and warehouse storage requirements. Provider availability varies by location and service.",
          "provider": { "@id": "https://intentharbour.vercel.app/#organization" }
        }
      },
      {
        "@type": "FAQPage",
        "@id": "https://intentharbour.vercel.app/industrial-racking-uk#faq",
        "mainEntity": [
          {
            "@type": "Question",
            "name": "Does it cost anything to request a quote?",
            "acceptedAnswer": { "@type": "Answer", "text": "No. Submitting an enquiry through this website is free. Any quote for equipment, design, installation or other work will be provided by the independent provider." }
          },
          {
            "@type": "Question",
            "name": "Who will contact me?",
            "acceptedAnswer": { "@type": "Answer", "text": "If you agree to sharing your details, a relevant independent provider may contact you about your requirements. Your enquiry is not automatically a booking or an accepted job." }
          },
          {
            "@type": "Question",
            "name": "Can I enquire about an existing racking system?",
            "acceptedAnswer": { "@type": "Answer", "text": "Yes. Select inspection or repair, relocation or modification, or describe your existing system and what you need in the enquiry message." }
          },
          {
            "@type": "Question",
            "name": "What information should I include?",
            "acceptedAnswer": { "@type": "Answer", "text": "Your town or postcode, the type of storage system, approximate warehouse dimensions or storage needs, and your preferred timescale can help a provider understand the project." }
          },
          {
            "@type": "Question",
            "name": "Does submitting an enquiry confirm that work can be carried out?",
            "acceptedAnswer": { "@type": "Answer", "text": "No. The provider will need to assess your requirements and confirm suitability, availability, scope and pricing directly with you." }
          }
        ]
      }
    ]
  };

  return (
    <main className="rack-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <header className="rack-nav">
        <a className="rack-brand" href="/"> <span className="rack-brand-mark">IR</span><span>Industrial Racking <small>UK</small></span></a>
        <a className="rack-nav-link" href="#enquiry">Request a quote <span>↗</span></a>
      </header>
      <section className="rack-hero">
        <div className="rack-hero-copy">
          <div className="rack-eyebrow"><span /> WAREHOUSE STORAGE & RACKING</div>
          <h1>Make more of<br /><em>your warehouse.</em></h1>
          <p>Explore industrial pallet racking, warehouse storage and mezzanine solutions. Tell us what you need and we will review whether a suitable independent provider may be available for your location and requirements.</p>
          <a className="rack-primary-link" href="#enquiry">Request a quote <span>→</span></a>
          <div className="rack-trust"><span>✓</span> Your enquiry is free and there is no obligation.</div>
        </div>
        <div className="rack-hero-visual" role="img" aria-label="Industrial warehouse racking with pallet storage">
          <div className="rack-visual-label"><b>STORAGE THAT WORKS</b><span>Plan · Configure · Grow</span></div>
        </div>
      </section>
      <section className="rack-services" aria-label="Industrial racking services">
        <article className="rack-service-card">
          <span className="rack-service-kicker">01 / PALLET STORAGE</span>
          <h2 className="rack-service-title">Industrial pallet racking</h2>
          <p className="rack-service-description">Explore pallet racking options and tell us about your stock, space and handling requirements. We will check whether a suitable independent provider may be available.</p>
        </article>
        <article className="rack-service-card">
          <span className="rack-service-kicker">02 / EXTRA SPACE</span>
          <h2 className="rack-service-title">Mezzanine floors</h2>
          <p className="rack-service-description">Enquire about making better use of warehouse height and floor space. Provider availability depends on your location and project.</p>
        </article>
        <article className="rack-service-card">
          <span className="rack-service-kicker">03 / SYSTEM DESIGN</span>
          <h2 className="rack-service-title">Warehouse solutions</h2>
          <p className="rack-service-description">Ask about new installations, extensions, reconfiguration or replacement. We will review your requirements before considering a provider referral.</p>
        </article>
      </section>
      <section className="rack-guidance">
        <div className="rack-section-heading">
          <div className="rack-eyebrow">PLANNING YOUR WAREHOUSE STORAGE</div>
          <h2>Choose a system around <em>your operation.</em></h2>
          <p>The right storage arrangement depends on the space available, the goods you handle and how your team moves stock around the warehouse. These are useful points to consider before requesting a quote.</p>
        </div>
        <div className="rack-guidance-grid">
          <article><span>01 / SPACE & LAYOUT</span><h3>Warehouse dimensions and layout</h3><p>Consider clear height, floor space, access routes, columns, doors and loading areas. A layout should support the way goods are received, stored and dispatched.</p></article>
          <article><span>02 / LOAD REQUIREMENTS</span><h3>Pallet sizes and weights</h3><p>Share the dimensions and expected weight of stored goods, along with the type of handling equipment used. A specialist can use this information when assessing suitable options.</p></article>
          <article><span>03 / ACCESS & WORKFLOW</span><h3>How stock is accessed</h3><p>Think about stock rotation, picking frequency, aisle access and whether different products need different storage arrangements.</p></article>
          <article><span>04 / EXISTING EQUIPMENT</span><h3>Inspection, repair or changes</h3><p>If you already have racking, describe its condition and the changes you are considering. Ask a competent specialist to assess safety and suitability before modifying or using damaged equipment.</p></article>
        </div>
        <div className="rack-guidance-note"><b>Important:</b> Racking design, installation, inspection and maintenance should be assessed by appropriately competent professionals. The information on this page is general guidance, not an engineering or safety assessment.</div>
        <a className="rack-primary-link" href="#enquiry">Discuss your warehouse requirements <span>→</span></a>
      </section>
      <section className="rack-process">
        <div className="rack-section-heading"><div className="rack-eyebrow">A SIMPLE ROUTE TO A QUOTE</div><h2>From enquiry to <em>next steps.</em></h2><p>Tell us what your warehouse needs. We will review the information and, where appropriate, connect it with a relevant independent provider.</p></div>
        <div className="rack-process-grid">
          <article><span>01</span><h3>Tell us about the project</h3><p>Share your location, the type of racking or storage you need, and any useful project details.</p></article>
          <article><span>02</span><h3>We review your enquiry</h3><p>We check the information you provide and consider whether it is suitable to pass to a relevant independent provider.</p></article>
          <article><span>03</span><h3>Discuss it with a provider</h3><p>If your details are shared with your permission, a provider may contact you to discuss requirements, availability and pricing.</p></article>
        </div>
      </section>
      <section className="rack-benefits">
        <div><div className="rack-eyebrow">A CLEAR, STRAIGHTFORWARD SERVICE</div><h2>Make your next step<br/><em>with more clarity.</em></h2></div>
        <div className="rack-benefit-list">
          <article><b>01</b><div><h3>No charge to submit an enquiry</h3><p>There is no fee for using this enquiry form. Any work and pricing are discussed directly with the independent provider.</p></div></article>
          <article><b>02</b><div><h3>Independent providers</h3><p>Providers are independent businesses, not employees of IntentHarbour. You can discuss their proposal directly with them.</p></div></article>
          <article><b>03</b><div><h3>No obligation to proceed</h3><p>Submitting an enquiry does not commit you to a purchase, installation or service.</p></div></article>
        </div>
      </section>
      <section className="rack-faq">
        <div className="rack-section-heading"><div className="rack-eyebrow">COMMON QUESTIONS</div><h2>Good to <em>know.</em></h2></div>
        <div className="rack-faq-list">
          <details><summary>Does it cost anything to request a quote?</summary><p>No. Submitting an enquiry through this website is free. Any quote for equipment, design, installation or other work will be provided by the independent provider.</p></details>
          <details><summary>Who will contact me?</summary><p>If you agree to sharing your details, a relevant independent provider may contact you about your requirements. Your enquiry is not automatically a booking or an accepted job.</p></details>
          <details><summary>Can I enquire about an existing racking system?</summary><p>Yes. Select inspection or repair, relocation or modification, or describe your existing system and what you need in the enquiry message.</p></details>
          <details><summary>What information should I include?</summary><p>Your town or postcode, the type of storage system, approximate warehouse dimensions or storage needs, and your preferred timescale can help a provider understand the project.</p></details>
          <details><summary>Does submitting an enquiry confirm that work can be carried out?</summary><p>No. The provider will need to assess your requirements and confirm suitability, availability, scope and pricing directly with you.</p></details>
        </div>
      </section>
      <section className="rack-enquiry-section" id="enquiry">
        <div className="rack-enquiry-intro">
          <div className="rack-eyebrow">TELL US WHAT YOU NEED</div>
          <h2>Let's find the<br /><em>right solution.</em></h2>
          <p>Complete the form and IntentHarbour will review whether a relevant independent provider may be available. Availability varies by location, service and project requirements. Please include as much useful detail as you can.</p>
          <div className="rack-promise"><b>What happens next?</b><p>We acknowledge your enquiry by email. If you agree to sharing your details, a relevant provider may contact you directly to discuss your requirements.</p></div>
        </div>
        <EnquiryForm websiteId={websiteId} />
      </section>
      <footer className="rack-footer"><a className="rack-brand" href="/"><span className="rack-brand-mark">IR</span><span>Industrial Racking <small>UK</small></span></a><span>Independent specialists · UK enquiries</span><a href="/privacy">Privacy Policy</a><a href="/terms">Terms of Use</a><a href="/">Powered by IntentHarbour</a></footer>
    </main>
  );
}
