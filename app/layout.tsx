import type { Metadata } from "next";
import "./globals.css";

const siteUrl = "https://project-business-iota.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "IntentHarbour | Better enquiries. Better business.",
    template: "%s | IntentHarbour",
  },
  description:
    "IntentHarbour connects customers looking for specialist services with independent businesses equipped to deliver them across the UK.",
  applicationName: "IntentHarbour",
  openGraph: {
    type: "website",
    locale: "en_GB",
    url: siteUrl,
    siteName: "IntentHarbour",
    title: "IntentHarbour | Better enquiries. Better business.",
    description:
      "A UK specialist lead generation network connecting customers with independent service businesses.",
  },
};
 
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-GB"><body>{children}</body></html>;
}
