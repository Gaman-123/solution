import type { Metadata, Viewport } from "next";
import { Anek_Latin } from "next/font/google";
import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import "./globals.css";

const anek = Anek_Latin({ subsets: ["latin", "latin-ext"], display: "swap" });

export const metadata: Metadata = {
  title: "CreditShield",
  description: "Find errors on your credit report, dispute them, and see what a lower loan rate is worth.",
};
export const viewport: Viewport = { themeColor: "#12312b" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" className={anek.className}>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
