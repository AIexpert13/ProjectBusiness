
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Warehouse Mezzanine Floors: UK Planning and Cost Guide",
  description:
    "Explore warehouse mezzanine floors, common applications, structural design, building regulations, fire safety and factors affecting installation costs in the UK.",
  alternates: {
    canonical:
      "https://intentharbour.vercel.app/industrial-racking-uk/mezzanine-guide",
  },
  openGraph: {
    title: "Warehouse Mezzanine Floors: UK Planning and Cost Guide",
    description:
      "A practical guide to planning additional warehouse space with a mezzanine floor.",
    url: "https://intentharbour.vercel.app/industrial-racking-uk/mezzanine-guide",
    type: "article",
  },
};

const sections = [
  {
    title: "What is a warehouse mezzanine floor?",
    body: "A warehouse mezzanine is an intermediate floor installed within an existing building to create additional usable space. Depending on the building and design, it can provide storage, picking areas, office accommodation, production space or other operational facilities without extending the building footprint.",
  },
  {
    title: "Common uses and configurations",
    body: "Mezzanine floors can support light storage, stock picking, workstations, offices and operational areas. Some projects combine mezzanine floors with pallet racking or shelving beneath and around the structure. The right arrangement depends on the intended use, building dimensions, access requirements and loading needs.",
  },
  {
    title: "Planning permission and building regulations",
    body: "Whether planning permission is required depends on the nature and circumstances of the project. Building regulations and other legal requirements may also apply. Businesses should establish the position with the relevant local planning authority and building control body before committing to a design or installation.",
  },
  {
    title: "Structural design and floor loading",
    body: "The proposed use determines important design requirements, including imposed loads, column positions, clearances, floor construction and connections. Existing building conditions and the suitability of the supporting floor must be assessed. A competent structural designer should establish the appropriate design basis and loading information.",
  },
  {
    title: "Fire safety, access and operational safety",
    body: "Fire precautions, escape routes, stairs, guarding, access gates, lighting and the movement of people and goods all need consideration. The fire strategy may be affected by the proposed layout and use. These issues should be considered early with appropriately competent design and fire-safety professionals.",
  },
  {
    title: "What affects mezzanine installation costs?",
    body: "Project costs can vary considerably. Relevant factors include the overall size, required load capacity, structural design, building height, column layout, flooring specification, stairs, handrails, fire protection, lighting, access equipment, installation complexity and any changes to existing services. A site-specific assessment is needed before a reliable quotation can be prepared.",
  },
  {
    title: "Choosing a mezzanine floor supplier",
    body: "Ask potential suppliers about comparable projects, design responsibilities, structural calculations, installation arrangements, building control coordination, fire-safety considerations and aftercare. Confirm exactly what is included in the quotation and which approvals, surveys or professional services remain your responsibility.",
  },
];

export default function MezzanineGuidePage() {
  return (
    <main
      style={{
        maxWidth: 900,
        margin: "0 auto",
        padding: "48px 22px",
        color: "#292820",
        lineHeight: 1.75,
      }}
    >
      <nav aria-label="Breadcrumb" style={{ fontSize: 14, marginBottom: 28 }}>
        <Link href="/" style={{ color: "#756b53" }}>Home</Link>
        {" / "}
        <Link href="/industrial-racking-uk" style={{ color: "#756b53" }}>
          Industrial Racking UK
        </Link>
        {" / "}
        <span>Mezzanine Guide</span>
      </nav>

      <header style={{ marginBottom: 42 }}>
        <p
          style={{
            color: "#88764f",
            fontWeight: 600,
            letterSpacing: 1.5,
            textTransform: "uppercase",
            fontSize: 13,
          }}
        >
          Warehouse Planning Guide
        </p>

        <h1 style={{ fontSize: "clamp(34px, 6vw, 48px)", lineHeight: 1.15 }}>
          Warehouse Mezzanine Floors: Planning, Costs and Key Considerations in the UK
        </h1>

        <p style={{ fontSize: 19, color: "#625f55" }}>
          A mezzanine floor can create valuable additional space inside an
          existing warehouse. But a successful project requires careful
          planning, structural design and consideration of building and
          operational requirements.
        </p>
      </header>

      <section
        style={{
          background: "#f5f2eb",
          padding: 26,
          borderRadius: 12,
          marginBottom: 38,
        }}
      >
        <h2 style={{ fontSize: 22, marginTop: 0 }}>
          Before planning a mezzanine project
        </h2>
        <p style={{ marginBottom: 0 }}>
          Establish what the additional floor will be used for, the loads it
          needs to support, the available building height, access arrangements
          and how it will affect existing warehouse operations. These details
          help shape a suitable design and quotation.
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

      <section
        style={{
          marginTop: 44,
          padding: 28,
          background: "#f5f2eb",
          borderRadius: 12,
        }}
      >
        <h2 style={{ fontSize: 25, marginTop: 0 }}>
          Exploring a warehouse mezzanine project?
        </h2>
        <p>
          Tell us about your warehouse, intended use and space requirements.
          IntentHarbour can review your enquiry and look for a suitable
          independent provider, subject to availability.
        </p>
        <Link
          href="/industrial-racking-uk#enquiry"
          style={{
            display: "inline-block",
            background: "#776747",
            color: "#fff",
            padding: "12px 22px",
            borderRadius: 7,
            textDecoration: "none",
            fontWeight: 600,
          }}
        >
          Submit a warehouse enquiry
        </Link>
      </section>

      <footer style={{ borderTop: "1px solid #e5e0d5", marginTop: 44, paddingTop: 24 }}>
        <p>
          <Link
            href="/industrial-racking-uk"
            style={{ color: "#776747", fontWeight: 600 }}
          >
            Return to Industrial Racking UK
          </Link>
        </p>
        <p style={{ fontSize: 13, color: "#777" }}>
          This guide provides general information, not legal, structural,
          engineering or fire-safety advice. Obtain appropriate professional
          advice for your specific project.
        </p>
      </footer>
    </main>
  );
}

