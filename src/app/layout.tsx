import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Clay Prospector",
    template: "%s · Clay Prospector",
  },
  description: "A rep-facing prospecting workspace powered by Clay search, Functions, and Workflows.",
  applicationName: "Clay Prospector",
  category: "business",
  keywords: ["Clay", "prospecting", "sales", "enrichment", "GTM"],
  robots: { index: false, follow: false },
  openGraph: {
    title: "Clay Prospector",
    description: "Search your market, enrich the winners, and export rep-ready prospect lists.",
    type: "website",
    siteName: "Clay Prospector",
  },
  twitter: {
    card: "summary_large_image",
    title: "Clay Prospector",
    description: "Search your market, enrich the winners, and export rep-ready prospect lists.",
  },
};

export const viewport = {
  themeColor: "#f6f3ee",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">{children}</body>
    </html>
  );
}
