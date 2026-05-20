import type { Metadata } from "next";
import Link from "next/link";
import { Github, Radar, Trophy } from "lucide-react";

import "./globals.css";

export const metadata: Metadata = {
  title: "GSSoC Tracker",
  description: "Leaderboard and PR scanner that actually validates contributions.",
  icons: {
    icon: "/icon.svg"
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased">
        <div className="min-h-screen bg-scan-grid bg-[length:48px_48px]">
          <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-xl">
            <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
              <Link href="/" className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-primary/35 bg-primary/10 text-primary shadow-glow">
                  <Radar className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="truncate font-mono text-sm font-semibold uppercase text-foreground">
                  GSSoC Tracker
                </span>
              </Link>
              <nav className="flex items-center gap-2">
                <Link
                  href="/leaderboard"
                  className="inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                  <Trophy className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Leaderboard</span>
                </Link>
                <a
                  href="https://github.com"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                  aria-label="GitHub"
                >
                  <Github className="h-4 w-4" aria-hidden="true" />
                </a>
              </nav>
            </div>
          </header>
          {children}
        </div>
      </body>
    </html>
  );
}
