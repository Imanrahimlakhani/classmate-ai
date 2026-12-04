import type { Metadata } from "next";
import {
  Caveat,
  Noto_Nastaliq_Urdu,
  Plus_Jakarta_Sans,
} from "next/font/google";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { StageProvider } from "@/components/providers/StageProvider";
import { Toaster } from "@/components/ui/Toaster";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  display: "swap",
});

const caveat = Caveat({
  variable: "--font-hand",
  subsets: ["latin"],
  weight: ["400", "600"],
  display: "swap",
});

const notoNastaliq = Noto_Nastaliq_Urdu({
  variable: "--font-urdu",
  subsets: ["arabic"],
  weight: ["400", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "ClassMate AI — Explains until you understand",
    template: "%s · ClassMate AI",
  },
  description:
    "The AI teacher that explains until you understand — in English or اردو. Snap homework, get verified steps, Guide or Visual lessons with Miss Ayesha.",
  openGraph: {
    title: "ClassMate AI — Explains until you understand",
    description:
      "Verified answers, adapts from Class 1 to university, English + Urdu, voice & accessibility.",
    type: "website",
  },
  icons: {
    icon: "/favicon.ico",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-stage="secondary"
      className={`${jakarta.variable} ${caveat.variable} ${notoNastaliq.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <AuthProvider>
          <StageProvider>
            {children}
            <Toaster />
          </StageProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
