/// <reference types="vite/client" />

declare module 'three/addons/libs/meshopt_simplifier.module.js' {
  export const MeshoptSimplifier: {
    supported: boolean;
    ready: Promise<void>;
    simplify<T extends Uint16Array | Uint32Array>(
      ids: T, xyz: Float32Array, stride: number, count: number, error: number,
      flags: ('ErrorAbsolute' | 'Prune' | 'LockBorder' | 'Permissive' | 'RegularizeLight')[]
    ): [T, number];
  };
}
