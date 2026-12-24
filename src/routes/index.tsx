import { createFileRoute } from "@tanstack/react-router";
import TerminalExplorer from "@/components/terminal/TerminalExplorer";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "departures.js — Explore Pearson, Atlanta & Heathrow" },
      { name: "description", content: "Step inside three remarkable airport terminals. Explore a full-screen, interactive 3D departure hall." },
      { property: "og:title", content: "departures.js — Three airports. A different perspective." },
      { property: "og:description", content: "An immersive 3D exploration of Toronto Pearson, Atlanta, and London Heathrow." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TerminalExplorer,
});
