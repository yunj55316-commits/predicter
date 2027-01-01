import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Football Intelligence Centre",
    short_name: "Football IQ",
    start_url: "/",
    display: "standalone",
    background_color: "#030718",
    theme_color: "#050b24",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
