import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Leaflet CSS/images are bundled locally; no external tile CDN other than
  // OpenStreetMap tiles at runtime (see components/RadiusMap.tsx).

  // Detection runs server-side (POST /api/detect, lib/detect-server.ts)
  // with onnxruntime-node. It is a native module: keep it external so
  // Next does not try to bundle the .node binary.
  serverExternalPackages: ["onnxruntime-node"],

  outputFileTracingIncludes: {
    // The detector reads the split INT8 model from public/models/ at
    // runtime; trace those files into the function bundle.
    "/api/detect": ["./public/models/dronex-yolov11x-int8.onnx.part*"],
    "/api/health": ["./public/models/dronex-yolov11x-int8.onnx.part*"],
  },
  outputFileTracingExcludes: {
    // onnxruntime-node ships ~566 MB of native binaries for every
    // platform, including a 271 MB CUDA provider. The Vercel function
    // only needs the linux/x64 CPU runtime; exclude everything else so
    // the function stays under Vercel's size limit.
    "/api/detect": [
      "./node_modules/onnxruntime-node/bin/napi-v6/darwin/**/*",
      "./node_modules/onnxruntime-node/bin/napi-v6/win32/**/*",
      "./node_modules/onnxruntime-node/bin/napi-v6/linux/arm64/**/*",
      "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/libonnxruntime_providers_cuda.so",
      "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/libonnxruntime_providers_tensorrt.so",
    ],
  },
};

export default nextConfig;
