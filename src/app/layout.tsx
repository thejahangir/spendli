import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { PWARegister } from "@/components/pwa-register";

export const metadata: Metadata = {
  title: "Spendli - Simple Family Expense Tracker",
  description:
    "Simple household expense tracker, monthly budgets, bill photo reader, and family sharing.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icons/favicon-spendli.png", type: "image/png" },
      { url: "/icons/pwa-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/pwa-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: ["/icons/favicon-spendli.png"],
    apple: [
      { url: "/icons/pwa-192.png", sizes: "192x192", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Spendli",
  },
};

export const viewport: Viewport = {
  themeColor: "#390099",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FFFFFF] font-normal text-[#000000] antialiased">
        <PWARegister />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
