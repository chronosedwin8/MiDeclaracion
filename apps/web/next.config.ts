import type { NextConfig } from "next";

const config: NextConfig = {
  // La API corre aparte (apps/api); se expone bajo /api en el mismo origen para el navegador.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${process.env.API_URL ?? "http://localhost:4000"}/api/:path*` }];
  },
  poweredByHeader: false,
};
export default config;
