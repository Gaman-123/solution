import type { NextConfig } from "next";
import path from "node:path";

const config: NextConfig = {
  turbopack: { root: path.resolve(".") },
  // Database drivers load native or WebAssembly files, so they run from node_modules as they are.
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
  outputFileTracingIncludes: { "/api/**": ["./db/schema.sql"] },
};

export default config;
