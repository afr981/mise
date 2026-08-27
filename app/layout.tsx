import type { Metadata } from "next";
import { Caprasimo, Figtree } from "next/font/google";
import { DesktopNav, MobileNav } from "@/components/nav";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
});

const caprasimo = Caprasimo({
  variable: "--font-caprasimo",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: { default: "Mise", template: "%s · Mise" },
  description: "Recetas, precios comparados y planificador de comidas",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${figtree.variable} ${caprasimo.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <DesktopNav />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-4 md:pb-10">
          {children}
        </main>
        <MobileNav />
        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
