
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Industrial Pallet Racking: UK Warehouse Buyer's Guide",
  description:
    "Learn about industrial pallet racking systems, warehouse layouts, storage requirements, safety considerations and choosing a suitable racking supplier in the UK.",
  alternates: {
    canonical: "https://intentharbour.vercel.app/industrial-racking-uk/guide",
  },
  openGraph: {
    title: "Industrial Pallet Racking: UK Warehouse Buyer's Guide",
    description:
      "A practical guide to choosing industrial pallet racking for your warehouse.",
    url: "https://intentharbour.vercel.app/industrial-racking-uk/guide",
    type: "article",
  },
};

const sections = [
  {
    title: "What is industrial pallet racking?",
    body: "Industrial pallet racking is a storage structure designed to hold palletised goods in a warehouse or distribution facility. It helps businesses organise stock, make better use of available space and manage access to stored products.",
  },
  {
    title: "Common types of pallet racking",
    body: "Selective pallet racking provides direct access to individual pallet positions and is widely used in warehouses. Double-deep systems increase storage density but require suitable handling equipment. Drive-in and drive-through systems are designed for higher-density storage where product rotation and access requirements allow. Push-back and pallet flow systems can also suit particular stock-handling operations.",
  },
  {
    title: "How to choose the right system",
    body: "Start by considering the products you store, pallet dimensions, expected loads, stock rotation, available floor space and the handling equipment used on site. The best arrangement depends on the way your warehouse operates, not simply on the number of pallet positions it can accommodate.",
  },
  {
    title: "Warehouse layout and space planning",
    body: "A warehouse layout needs to consider aisle widths, vehicle movements, loading and unloading areas, pedestrian routes, access points, building columns, floor conditions and any existing equipment. A suitable design should support safe and efficient day-to-day operations.",
  },
  {
    title: "Installation, inspection and maintenance",
    body: "Racking should be designed, installed and maintained by appropriately competent professionals. Businesses should have suitable inspection arrangements, report damage promptly and follow the manufacturer's and relevant professional guidance. Changes to the layout or loading arrangements should be assessed before implementation.",
  },
  {
    title: "Questions to ask a racking supplier",
    body: "Ask about their experience with similar warehouse projects, proposed system design, load information, installation arrangements, inspection support, maintenance options and what information they need from you before preparing a quotation. Make sure the scope and responsibilities are clear.",
  },
];

export default function IndustrialRackingGuidePage() {
  return (
    <main style={{ maxWidth: 900, margin: "0 auto", padding: "48px 22px", color: "#292820", lineHeight: 1.75 }}>
      <nav aria-label="Breadcrumb" style={{ fontSize: 14, marginBottom: 28 }}>
        <Link href="/" style={{ color: "#756b53" }}>Home</Link>
        {" / "}
        <Link href="/industrial-racking-uk" style={{ color: "#756b53" }}>Industrial Racking UK</Link>
        {" / "}
        <span>Buyer's Guide</span>
      </nav>

      <header style={{ marginBottom: 42 }}>
        <p style={{ color: "#88764f", fontWeight: 600, letterSpacing: 1.5, textTransform: "uppercase", fontSize: 13 }}>
          Warehouse Storage Guide
        </p>
        <h1 style={{ fontSize: "clamp(34px, 6vw, 48px)", lineHeight: 1.15, marginBottom: 20 }}>
          Industrial Pallet Racking: A UK Warehouse Buyer's Guide
        </h1>
        <p style={{ fontSize: 19, color: "#625f55" }}>
          Choosing a pallet racking system involves more than finding extra storage space. This guide explains the main considerations for businesses planning a new warehouse installation, upgrading existing equipment or reviewing their storage arrangements.
        </p>
      </header>

      <section style={{ background: "#f5f2eb", padding: 26, borderRadius: 12, marginBottom: 38 }}>
        <h2 style={{ fontSize: 22, marginTop: 0 }}>What should you consider first?</h2>
        <p style={{ marginBottom: 0 }}>
          Before requesting quotations, gather information about your pallet sizes, maximum loads, stock volumes, handling equipment, warehouse dimensions and operational requirements. This gives a suitable supplier a much clearer starting point.
        </p>
      </section>

      {sections.map((section, index) => (
        <section key={section.title} style={{ marginBottom: 34 }}>
          <h2 style={{ fontSize: 25, lineHeight: 1.3 }}>
            {index + 1}. {section.title}
          </h2>
          <p>{section.body}</p>
        </section>
      ))}

      <section style={{ marginTop: 44, padding: 28, background: "#f5f2eb", borderRadius: 12 }}>
        <h2 style={{ fontSize: 25, marginTop: 0 }}>Planning a warehouse racking project?</h2>
        <p>
          If you are considering industrial pallet racking, mezzanine floors, warehouse storage systems, inspections or modifications, you can submit an enquiry through IntentHarbour. We can review your requirements and look for a suitable independent provider, subject to availability.
        </p>
        <p style={{ marginBottom: 0 }}>
          <Link href="/industrial-racking-uk#enquiry" style={{ display: "inline-block", background: "#776747", color: "#fff", padding: "12px 22px", borderRadius: 7, textDecoration: "none", fontWeight: 600 }}>
            Submit a warehouse enquiry
          </Link>
        </p>
      </section>

      <footer style={{ borderTop: "1px solid #e5e0d5", marginTop: 44, paddingTop: 24 }}>
        <p>
          <Link href="/industrial-racking-uk" style={{ color: "#776747", fontWeight: 600 }}>
            Return to Industrial Racking UK
          </Link>
        </p>
        <p style={{ fontSize: 13, color: "#777" }}>
          This guide provides general information, not engineering or safety advice. Racking design, loading, installation and inspection should be assessed by appropriately competent professionals.
        </p>
      </footer>
    </main>
  );
}

