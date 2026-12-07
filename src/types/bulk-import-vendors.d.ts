declare module "heic-convert" {
  const convert: (options: {
    buffer: Uint8Array;
    format: "JPEG" | "PNG";
    quality?: number;
  }) => Promise<ArrayBuffer>;
  export default convert;
}
declare module "rtf-parser" {
  const parse: {
    string: (
      value: string,
      callback: (
        error: Error | null,
        document: { content: { content: { value: string }[] }[] },
      ) => void,
    ) => void;
  };
  export default parse;
}
declare module "pdfjs-dist/legacy/build/pdf.worker.mjs" {
  export const WorkerMessageHandler: unknown;
}
