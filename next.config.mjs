import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  devIndicators: false,
};

export default (phase) => {
  // Boosted demo odds must never reach a real-money build.
  if (process.env.NEXT_PUBLIC_DEMO_BOOST === "true" && process.env.CASINOVA_REAL_MONEY === "true") {
    throw new Error(
      "NEXT_PUBLIC_DEMO_BOOST=true is not allowed in a real-money build (CASINOVA_REAL_MONEY=true). " +
        "Remove it from .env.local / the build environment."
    );
  }
  return {
    ...nextConfig,
    // Keep production builds from overwriting a running dev server's chunks.
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
  };
};
