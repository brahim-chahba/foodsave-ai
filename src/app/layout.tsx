import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Unbounded } from "next/font/google";
import { FoodProvider } from "@/lib/store";
import { Shell } from "@/components/Shell";
import "./globals.css";

const unbounded = Unbounded({ variable: "--font-unbounded", subsets: ["latin"], weight: ["500", "700"] });
const instrument = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "FoodSave",
  description: "Know what to eat first, cook what's at risk and share the rest.",
};

export const viewport: Viewport = {
  themeColor: "#2b1838",
};


export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${unbounded.variable} ${instrument.variable} antialiased`} suppressHydrationWarning>
      <body className="font-sans" suppressHydrationWarning>
        <FoodProvider>
          <Shell>{children}</Shell>
        </FoodProvider>
      </body>
    </html>
  );
}
