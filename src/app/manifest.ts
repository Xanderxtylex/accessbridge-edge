import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AccessBridge Edge",
    short_name: "AccessBridge",
    description:
      "Turn notices (text, screenshots, photos, PDFs) into spoken, source-proven steps, on your own device whenever possible, including offline.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f7f5ef",
    theme_color: "#0b3d3a",
    lang: "en",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Android Chrome (installed PWA): share an image, PDF or text from another app straight in.
    // Handled by the service worker (public/sw.js), so it works offline. Not available on iOS.
    share_target: {
      action: "/share-target",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        title: "title",
        text: "text",
        url: "url",
        files: [{ name: "file", accept: ["image/png", "image/jpeg", "image/webp", "application/pdf", "text/plain"] }],
      },
    },
  };
}
