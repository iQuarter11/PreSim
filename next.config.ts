import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The local editor is opened at this loopback address as well as localhost.
  allowedDevOrigins: ["127.0.0.1"],
  // Keep the development badge clear of the Design / Calculate switch.
  devIndicators: { position: "bottom-right" },
};

export default nextConfig;
