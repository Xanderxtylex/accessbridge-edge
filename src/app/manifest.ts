import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AccessBridge Edge",
    short_name: "AccessBridge",
    description:
      "Turn flyers, screenshots, PDFs and messages into clear spoken steps, each linked to the exact words it came from. Works on your device, even offline.",
    id: "/",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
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
