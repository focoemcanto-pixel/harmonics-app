import type { Metadata, Viewport } from "next";
import "./globals.css";
import { TEMA_BOOT_SCRIPT } from "@/lib/admin/tema";

const FUNDO_BOOT_SCRIPT = "try{if(document.documentElement.getAttribute('data-hx-tema')!=='dia')document.documentElement.style.backgroundColor='#050505'}catch(e){}";
import { ToastProvider } from "@/components/ui/ToastProvider";
import ConfirmDialogProvider from "@/components/ui/ConfirmDialogProvider";
import GoogleMapsScriptClient from "@/components/GoogleMapsScriptClient";
import GlobalPlayerRoot from "@/components/player/GlobalPlayerRoot";
import RouteScopedEnhancements from "@/components/RouteScopedEnhancements";
import ServiceWorkerRegistration from "@/components/ServiceWorkerRegistration";

const APPLE_STARTUP_IMAGES = [
    { url: "/abertura/iphone-1320x2868.png", media: "(device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
    { url: "/abertura/iphone-1260x2736.png", media: "(device-width: 420px) and (device-height: 912px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
    { url: "/abertura/iphone-1206x2622.png", media: "(device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
    { url: "/abertura/iphone-1290x2796.png", media: "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
    { url: "/abertura/iphone-1179x2556.png", media: "(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
    { url: "/abertura/iphone-1284x2778.png", media: "(device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
    { url: "/abertura/iphone-1170x2532.png", media: "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
    { url: "/abertura/iphone-1125x2436.png", media: "(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
    { url: "/abertura/iphone-1242x2688.png", media: "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
    { url: "/abertura/iphone-828x1792.png", media: "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" },
    { url: "/abertura/iphone-1242x2208.png", media: "(device-width: 414px) and (device-height: 736px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" },
    { url: "/abertura/iphone-750x1334.png", media: "(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" },
];

export const metadata: Metadata = {
  title: "Harmonics",
  description: "Gestão profissional de eventos musicais",
  applicationName: "Harmonics",
  manifest: "/site.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Harmonics",
    statusBarStyle: "default",
    // Abertura pelo ícone no iPhone: sem esta imagem o iOS mostra uma tela branca até a primeira pintura.
    // É o ícone aprovado centralizado sobre o próprio fundo (#0a070a), uma por tamanho de tela.
    startupImage: APPLE_STARTUP_IMAGES,
  },
  openGraph: {
    title: "Harmonics",
    description: "Gestão profissional de eventos musicais",
    url: "https://app.bandaharmonics.com",
    images: ["/og-image.png"],
  },
  icons: {
    icon: "/favicon.png?v=2",
    shortcut: "/favicon.png?v=2",
    apple: "/apple-touch-icon.png?v=2",
  },
};

const GOOGLE_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f172a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: TEMA_BOOT_SCRIPT }} />
        {/* Fundo no próprio documento: o 1º quadro não depende do CSS externo (no tema claro fica o fundo do CSS). */}
        <script dangerouslySetInnerHTML={{ __html: FUNDO_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ToastProvider>
          <GlobalPlayerRoot>
            <ConfirmDialogProvider>{children}</ConfirmDialogProvider>
          </GlobalPlayerRoot>
        </ToastProvider>
        <RouteScopedEnhancements />
        <ServiceWorkerRegistration />
        <GoogleMapsScriptClient apiKey={GOOGLE_MAPS_KEY} />
      </body>
    </html>
  );
}
