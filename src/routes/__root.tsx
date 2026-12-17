import { HeadContent, Scripts, createRootRouteWithContext } from "@tanstack/react-router"
import { Suspense, lazy } from "react"
import { TooltipProvider } from "@/components/ui/tooltip"
import { THEME_INIT_SCRIPT, ThemeProvider } from "@/lib/theme-context"
import type { makeQueryClient } from "@/lib/query-client"
import { ServiceWorkerRegistrar } from "@/components/pwa/ServiceWorkerRegistrar"

import appCss from "../styles.css?url"

// Devtools hanya dimuat saat development — tidak ikut di bundle produksi.
const Devtools = lazy(async () => {
  const [{ TanStackDevtools }, { TanStackRouterDevtoolsPanel }] = await Promise.all([
    import("@tanstack/react-devtools"),
    import("@tanstack/react-router-devtools"),
  ])
  return {
    default: () => (
      <TanStackDevtools
        config={{ position: "bottom-right" }}
        plugins={[{ name: "Tanstack Router", render: <TanStackRouterDevtoolsPanel /> }]}
      />
    ),
  }
})

interface RouterContext {
  queryClient: ReturnType<typeof makeQueryClient>
}

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        // viewport-fit=cover: paint under the notch and pad content with
        // env(safe-area-inset-*). interactive-widget: the Android keyboard
        // shrinks the layout viewport the way iOS does. Zoom stays enabled.
        content:
          "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content",
      },
      {
        name: "color-scheme",
        content: "dark light",
      },
      {
        title: "Traxio",
      },
      // PWA
      // Status bar color; lib/theme-context.tsx keeps it in step with the
      // in-app light/dark mode.
      { name: "theme-color", content: "#070b14" },
      { name: "application-name", content: "Traxio" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Traxio" },
      // Installed iOS app draws under the status bar; the header pads itself
      // with env(safe-area-inset-top).
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "manifest", href: "/manifest.json" },
      { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
      { rel: "icon", href: "/icon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  notFoundComponent: () => (
    <main className="container mx-auto p-4 pt-16">
      <h1>404</h1>
      <p>The requested page could not be found.</p>
    </main>
  ),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    // The init script may swap `dark` / data-theme before hydration.
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <ThemeProvider>
          <TooltipProvider>
            {children}
          </TooltipProvider>
        </ThemeProvider>
        <ServiceWorkerRegistrar />
        {import.meta.env.DEV && (
          <Suspense>
            <Devtools />
          </Suspense>
        )}
        <Scripts />
      </body>

    </html>
  )
}
