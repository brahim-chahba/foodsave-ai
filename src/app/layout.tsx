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

function Loading() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <p className="font-display text-2xl font-bold">FoodSave</p>
    </div>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${unbounded.variable} ${instrument.variable} antialiased`}>
      <body className="font-sans">
        <FoodProvider fallback={<Loading />}>
          <Shell>{children}</Shell>
        </FoodProvider>
      </body>
    </html>
  );
}
