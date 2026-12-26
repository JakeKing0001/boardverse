import { NotificationsProvider } from "./components/Notifications";
import { PieceProvider } from "./components/PieceContext";
import "./globals.css";
import { Toaster } from "react-hot-toast";
import localFont from "next/font/local";
import type { Metadata, Viewport } from "next";

const geist = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  display: "swap",
  weight: "100 900",
});

export const metadata: Metadata = {
  // Senza, Vercel userebbe il primo dominio del progetto anche se non è ancora attivo.
  metadataBase: new URL("https://board-verse-new.vercel.app"),
  title: {
    default: "BoardVerse",
    template: "%s | BoardVerse",
  },
  description: "Scacchi in due sullo stesso schermo, online o contro Stockfish, con problemi di matto e scacchiera 3D.",
  icons: { icon: "/logo.svg" },
  applicationName: "BoardVerse",
  category: "games",
  openGraph: {
    type: "website",
    locale: "it_IT",
    siteName: "BoardVerse",
    title: "BoardVerse",
    description: "Scacchi in due sullo stesso schermo, online o contro Stockfish, con problemi di matto e scacchiera 3D.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0a4737" },
    { media: "(prefers-color-scheme: dark)", color: "#11362a" },
  ],
};

/**
 * Root layout component for the application.
 *
 * @param children - The React node(s) to be rendered within the layout.
 * @returns The root HTML structure including metadata and context providers.
 *
 * @remarks
 * - Sets up the HTML document structure with language, viewport, theme color, and favicon.
 * - Wraps the application content with `PieceProvider` for context management.
 * - Renders a `Toaster` component for notifications.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="it" data-scroll-behavior="smooth">
      <body className={`${geist.variable} font-sans antialiased`}>
        {/* Sotto la barra: sul telefono gli avvisi coprivano la campanella. */}
        <Toaster containerStyle={{ top: 76 }} />
        <PieceProvider>
          <NotificationsProvider>{children}</NotificationsProvider>
        </PieceProvider>
      </body>
    </html>
  );
}
