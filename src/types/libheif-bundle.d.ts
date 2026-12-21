declare module "libheif-js/libheif-wasm/libheif-bundle.mjs" {
  interface HeifDisplayTarget {
    data: Uint8ClampedArray;
    width: number;
    height: number;
  }

  interface HeifImageHandle {
    get_width(): number;
    get_height(): number;
    is_primary?(): boolean;
    display(
      imageData: HeifDisplayTarget,
      callback: (displayData: HeifDisplayTarget | null) => void,
    ): void;
    free(): void;
  }

  interface HeifDecoderInstance {
    decode(buffer: Uint8Array | ArrayBuffer): HeifImageHandle[];
    decoder?: { delete?: () => void };
  }

  interface LibHeifModule {
    ready?: Promise<unknown>;
    HeifDecoder: new () => HeifDecoderInstance;
  }

  function initLibheif(): LibHeifModule;
  export default initLibheif;
}
