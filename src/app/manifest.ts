import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Expense Manager",
    short_name: "Expenses",
    description: "Log spending quickly and review expense analytics.",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f6f0",
    theme_color: "#254b38",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
    shortcuts: [{
      name: "Add expense",
      short_name: "Add expense",
      description: "Open the Quick Add expense shortcut.",
      url: "/add",
      icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
    }],
  };
}
