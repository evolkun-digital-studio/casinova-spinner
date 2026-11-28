import type { Metadata, Viewport } from "next";
import AppShell from "@/components/AppShell";
import "./globals.css";
import "./sweet-burst.css";
import "./roulette.css";
import "./jet-rush.css";
import "./mines.css";
import "./plinko.css";
import "./game-fullscreen.css";

export const metadata: Metadata = {
  title: { default: "Live Roulette | Casinova", template: "%s | Casinova" },
  description: "Casinova demo casino: live 3D Lucky Roulette, the Sweet Burst candy tumble game, the Jet Rush crash game, Mines and Plinko, with one shared demo wallet.",
};

export const viewport: Viewport = {
  themeColor: "#050806",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800;900&family=Cinzel:wght@700;900&family=Roboto+Condensed:wght@400;500;600;700&family=Roboto:wght@300;400;500;700;800;900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        {/* shell lives here so the wallet (and its balance) survives page changes */}
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
