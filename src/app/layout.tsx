import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Expense Manager",
  description: "Log everyday spending and see where your money goes.",
  applicationName: "Expense Manager",
  appleWebApp: { capable: true, title: "Expense Manager", statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: "#f5f6f0" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
