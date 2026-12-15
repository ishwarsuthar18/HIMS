import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "WardDesk · Hospital operations",
  description: "Fictional hospital operations demonstration",
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
