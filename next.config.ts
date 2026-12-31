import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // People may type the quiz address a few ways; they all land on /biblequiz.
  async redirects() {
    return ["/bible-quiz", "/bible_quiz", "/bible%20quiz", "/games/bible-quiz", "/quiz"].map((source) => ({
      source,
      destination: "/biblequiz",
      permanent: false,
    }));
  },
  // /calendar is a self-contained page that lives in public/calendar/.
  async rewrites() {
    return [{ source: "/calendar", destination: "/calendar/index.html" },
      // /christmas is the guest view of the same page (flyer QR code).
      { source: "/christmas", destination: "/calendar/index.html" },
      // /2027 is the Scripture Collection, a self-contained page in public/2027/.
      { source: "/2027", destination: "/2027/index.html" }];
  },
};

export default nextConfig;
