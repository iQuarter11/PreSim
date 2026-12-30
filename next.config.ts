import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The local editor is opened at this loopback address as well as localhost.
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
