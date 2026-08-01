import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "A11yGuardian | AI-Powered Accessibility Assistant",
  description: "A premium accessibility audit experience for building websites everyone can use.",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
  },
  metadataBase: new URL("https://a11yguardian.example"),
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
