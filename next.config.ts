import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Lets lib/take-shape.ts show next year's theme on preview deployments only.
  env: { TAKE_SHAPE_PREVIEW: process.env.VERCEL_ENV === "preview" ? "1" : "" },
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
