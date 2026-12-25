import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How IntentHarbour collects, uses, stores and shares personal information.",
  alternates: { canonical: "https://intentharbour.vercel.app/privacy" },
};

const sections = [
  {
    title: "1. Who is responsible for your information?",
    body: <>
      <p>IntentHarbour is a trading name currently operated by an individual in the United Kingdom. It is not currently a registered limited company.</p>
      <p><strong>Privacy contact:</strong> <a href="mailto:havenlyservices@proton.me">havenlyservices@proton.me</a>.</p>
      <p><strong>Important operator detail:</strong> The operator's full legal name should be added here before the service is promoted for general public use. This policy identifies the service and its contact email, but the trading name alone may not fully identify the data controller for UK data protection purposes.</p>
    </>
  },
  {
    title: "2. Information we collect",
    body: <>
      <p>Depending on how you use the website, we may collect:</p>
      <ul>
        <li>Contact and enquiry details, such as your name, email address, telephone number and town or postcode.</li>
        <li>Information about the service you need, your project and any message you submit.</li>
        <li>Your choices and records relating to permission to share an enquiry with an independent provider.</li>
        <li>Information supplied when a business contacts us about a potential partnership.</li>
        <li>Basic technical and security information generated when you use the website, where this is necessary to operate and protect it.</li>
      </ul>
      <p>Please do not submit sensitive personal information or confidential material in an enquiry.</p>
    </>
  },
  {
    title: "3. How we use information",
    body: <>
      <p>We use information to receive and review enquiries, assess whether a relevant independent provider may be available, respond to messages, send service-related acknowledgement emails, manage supplier relationships, maintain records and protect the website against misuse.</p>
      <p>Submitting an enquiry does not create a booking or guarantee that a provider is available or will accept the work.</p>
    </>
  },
  {
    title: "4. When we share an enquiry",
    body: <>
      <p>We will only pass your identifiable enquiry details to a relevant independent service provider where you have actively agreed to that sharing through the enquiry form. The provider may then contact you to discuss your requirements.</p>
      <p>Providers are separate businesses and are responsible for their own handling of your information once it is shared with them. Their own privacy notices and terms will apply to their subsequent dealings with you.</p>
      <p>We do not sell customer enquiry details. We may also disclose information where required by law or where necessary to establish, exercise or defend legal claims.</p>
    </>
  },
  {
    title: "5. Our lawful reasons for using information",
    body: <>
      <p>Depending on the circumstances, we rely on one or more of the following lawful bases under UK data protection law:</p>
      <ul>
        <li><strong>Steps at your request:</strong> to receive and assess an enquiry and take steps you ask us to take.</li>
        <li><strong>Consent:</strong> for the specific sharing of your enquiry details with an independent provider, as described beside the form.</li>
        <li><strong>Legitimate interests:</strong> to respond to business partnership enquiries, operate and secure the service, maintain appropriate records and improve our processes, where those interests are not overridden by your rights.</li>
        <li><strong>Legal obligation:</strong> where we need to retain or disclose information to comply with the law.</li>
      </ul>
      <p>Where we rely on consent, you can withdraw it for future processing by contacting us. Withdrawal does not affect processing already carried out lawfully.</p>
    </>
  },
  {
    title: "6. Emails and service providers",
    body: <>
      <p>We may use specialist technology providers to host the website and database, operate authentication and send service emails. These currently include Vercel, Supabase and Resend. They process information on our behalf to provide their services and under their applicable terms and safeguards.</p>
      <p>Some technology providers may process information in countries outside the UK. Where personal information is transferred internationally, appropriate safeguards will be used where required by data protection law.</p>
      <p>We send transactional messages such as enquiry acknowledgements and relevant service communications. We do not use an enquiry submission as permission to add you to a general marketing mailing list.</p>
    </>
  },
  {
    title: "7. How long we keep information",
    body: <>
      <p>We keep personal information only for as long as it is reasonably necessary for the purpose for which it was collected. Our current standard review periods are:</p>
      <ul>
        <li><strong>Customer enquiries:</strong> normally up to 24 months after the enquiry is closed or the last meaningful activity, whichever is later. If an enquiry is still active, disputed or linked to an unresolved charge or legal claim, we may retain the minimum information needed for that matter for longer.</li>
        <li><strong>Business partnership enquiries and supplier prospects:</strong> normally up to 24 months after the last meaningful contact if no business relationship is established.</li>
        <li><strong>Active supplier account and contact details:</strong> while the supplier relationship remains active, with a review when it ends. We retain only information needed for any continuing contractual, dispute or legal obligations.</li>
        <li><strong>Invoice, payment and accounting records:</strong> normally 6 years from the relevant invoice or transaction date where needed for tax, accounting or legal purposes. Some circumstances may require a different period.</li>
        <li><strong>Routine enquiry and supplier email notification logs:</strong> normally 12 months after the notification, unless needed to investigate a complaint or dispute.</li>
        <li><strong>Invoice, payment and payment-reminder communication records:</strong> retained with the relevant financial record where needed to evidence billing, payment or a dispute, normally up to 6 years.</li>
        <li><strong>Supplier login accounts:</strong> while the account is active and needed to provide portal access. Accounts should be reviewed when a supplier relationship ends.</li>
      </ul>
      <p>At the end of a review period, we will delete or anonymise information unless there is a documented reason to retain it for longer. We may keep a restricted record of a deletion or request where necessary to demonstrate compliance.</p>
      <p>These are standard review periods, not a promise that every record will be automatically deleted on a particular date. We may delete information sooner where it is no longer needed, and retain the minimum necessary for an active enquiry, legal claim or statutory record-keeping requirement.</p>
    </>
  },
  {
    title: "8. Cookies and similar technologies",
    body: <>
      <p>The website may use essential technical storage or cookies where needed for security, authentication and the operation of protected supplier or administration areas. We do not currently describe these as advertising cookies. If analytics, advertising or other non-essential technologies are introduced, this policy and any required consent controls will be updated before they are used.</p>
    </>
  },
  {
    title: "9. Keeping information secure",
    body: <>
      <p>We use technical and organisational measures intended to protect information against unauthorised access, loss, misuse or disclosure. No internet transmission or storage system can be guaranteed to be completely secure.</p>
    </>
  },
  {
    title: "10. Your data protection rights",
    body: <>
      <p>Depending on the circumstances, you may have the right to request access to your personal information, correction, erasure, restriction of processing, data portability, or to object to processing. Where processing is based on consent, you may withdraw that consent.</p>
      <p>To exercise a right, contact <a href="mailto:havenlyservices@proton.me">havenlyservices@proton.me</a>. We may need to verify your identity before responding. You also have the right to complain to the UK Information Commissioner's Office (ICO): <a href="https://ico.org.uk/make-a-complaint/">ico.org.uk/make-a-complaint</a>.</p>
    </>
  },
  {
    title: "11. Third-party websites",
    body: <p>Our website may link to external websites. We are not responsible for the privacy practices or content of those websites. Please read their privacy notices before providing information to them.</p>
  },
  {
    title: "12. Changes to this policy",
    body: <p>We may update this policy as the service, technology or legal requirements change. The latest version will be published on this page with its revision date.</p>
  }
];

export default function PrivacyPage() {
  return (
    <main style={{ minHeight: "100vh", background: "#f6f5f0", color: "#24332d" }}>
      <header style={{ padding: "24px max(6vw, 24px)", borderBottom: "1px solid #dfe3dc", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20 }}>
        <a href="/" style={{ color: "inherit", textDecoration: "none", fontWeight: 750, letterSpacing: "-.4px" }}>IntentHarbour</a>
        <span style={{ display: "flex", gap: 18 }}><a href="/terms" style={{ color: "inherit" }}>Terms of Use</a><a href="/" style={{ color: "inherit" }}>Back to website</a></span>
      </header>
      <article style={{ maxWidth: 850, margin: "0 auto", padding: "64px 24px 90px", lineHeight: 1.75 }}>
        <p style={{ color: "#668071", fontSize: 12, fontWeight: 700, letterSpacing: 2 }}>YOUR INFORMATION</p>
        <h1 style={{ fontSize: "clamp(38px, 6vw, 58px)", lineHeight: 1.08, letterSpacing: "-2px", margin: "12px 0 16px" }}>Privacy Policy</h1>
        <p style={{ color: "#66736c" }}>Last updated: 25 December 2026</p>
        <p>This policy explains how IntentHarbour handles personal information when you visit our website, submit an enquiry or contact us about a business partnership.</p>
        <div style={{ background: "#e9eee8", borderLeft: "3px solid #789583", padding: "16px 20px", margin: "28px 0 36px" }}>
          <strong>Please note:</strong> IntentHarbour is currently operated by an individual and is not an incorporated company. The operator's full legal name still needs to be added to the controller details in section 1 before broad public launch.
        </div>
        {sections.map(section => (
          <section key={section.title} style={{ marginTop: 30 }}>
            <h2 style={{ fontSize: 23, lineHeight: 1.25, letterSpacing: "-.5px", marginBottom: 12 }}>{section.title}</h2>
            <div>{section.body}</div>
          </section>
        ))}
        <p style={{ marginTop: 44, paddingTop: 20, borderTop: "1px solid #dfe3dc" }}>Privacy questions? Email <a href="mailto:havenlyservices@proton.me">havenlyservices@proton.me</a>.</p>
      </article>
    </main>
  );
}
