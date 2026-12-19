/** Port for static files shipped with the site (sample photos copied into media). */
export type Assets = {
  /** The file's bytes, or null when there is no such file. */
  read(path: string): Promise<ArrayBuffer | null>;
};

/** Test fake: files given as text or bytes. */
export function memoryAssets(files: Readonly<Record<string, string | Uint8Array>>): Assets {
  const encoder = new TextEncoder();
  return {
    async read(path) {
      if (!Object.hasOwn(files, path)) return null;
      const file = files[path] as string | Uint8Array;
      const bytes = typeof file === "string" ? encoder.encode(file) : file;
      return bytes.slice().buffer;
    },
  };
}
