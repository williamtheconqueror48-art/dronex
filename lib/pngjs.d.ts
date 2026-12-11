// Minimal typings for pngjs (the package ships none). Only the sync
// decode path used by lib/detect-server.ts is declared.
declare module 'pngjs' {
  export interface PngImage {
    width: number;
    height: number;
    data: Buffer;
  }
  export const PNG: {
    sync: {
      read(buffer: Buffer): PngImage;
    };
  };
}
