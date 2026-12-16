import type { Metadata } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import { Suspense } from "react";
import Link from "next/link";
import { Nav } from "@/components/nav";
import "./globals.css";

const body = Barlow({
  variable: "--font-body",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
});
const display = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin", "latin-ext"],
  weight: ["500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "Fantazi Liga",
  description: "Napravi svoju fantasy ligu za odeljenje, ekipu, kancelariju ili bend",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="sr" className={`${body.variable} ${display.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <header className="relative z-30 bg-background lg:sticky lg:top-0 lg:bg-background/90 lg:backdrop-blur">
          <div className="relative mx-auto flex max-w-6xl items-center gap-x-4 px-4 lg:gap-x-8">
            <Link href="/" className="flex items-center gap-2 py-2 lg:py-3">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-accent font-display text-lg font-extrabold text-white shadow-lg shadow-accent/40">
                FL
              </span>
              <span className="font-display text-2xl font-extrabold uppercase leading-none tracking-tight">
                Fantazi<span className="text-accent"> Liga</span>
              </span>
            </Link>
            <Suspense fallback={null}>
              <Nav />
            </Suspense>
          </div>
          <div className="orange-band h-[3px]" />
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">{children}</main>
      </body>
    </html>
  );
}
