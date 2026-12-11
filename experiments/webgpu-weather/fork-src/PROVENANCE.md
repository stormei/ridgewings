# Pinned test-only source

These 64 source files are copied unchanged from the transitive relative-import graph of `src/webgpu/index.ts` in the installed `@yong_three/three-clouds@0.1.3` npm package. Their original comments and credits are retained. The original implementation is by Shota Matsuda / Takram; the unofficial WebGPU port is maintained by ly05010419 (https://github.com/ly05010419/three-geospatial).

The lab imports this local copy so its Vite shader transforms behave identically in development and production builds, without stale immutable node_modules URLs. `../fork-patches.js` applies the documented jitter and powder-lighting adaptations at build/serve time; this copy and the installed dependency remain unmodified. The translated-frame inverse is adapted separately in `../webgpu.js`.
