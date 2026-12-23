import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IntentHarbour | Better enquiries. Better business.",
  description: "A specialist lead generation network connecting customers with capable service businesses across the UK.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-GB"><body>{children}</body></html>;
}