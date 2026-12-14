import type { MetadataRoute } from "next";

// Lets staff "Add to Home Screen" so the app opens full-screen like a native app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BMS Factory",
    short_name: "BMS Factory",
    description: "BMS Hydrocarbons factory management",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#111111",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
