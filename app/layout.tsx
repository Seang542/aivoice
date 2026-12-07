import type { Metadata } from "next"
import { Geist, Geist_Mono, Noto_Sans_Lao } from "next/font/google"

import "./globals.css"
import { AppHeader } from "@/components/app-header"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/sonner"
import { cn } from "@/lib/utils"

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" })
const lao = Noto_Sans_Lao({ subsets: ["lao"], variable: "--font-lao" })
const fontMono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" })

export const metadata: Metadata = {
  title: "AI Voice — Gemini TTS",
  description: "Text-to-speech with Gemini 3.8 Flash TTS",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("antialiased", fontMono.variable, "font-sans", geist.variable, lao.variable)}
    >
      <body className="min-h-svh bg-muted/40">
        <ThemeProvider>
          <AppHeader />
          {children}
          <Toaster richColors position="top-center" />
        </ThemeProvider>
      </body>
    </html>
  )
}
