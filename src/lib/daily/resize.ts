/** The longest edge sent to the server; the server re-encodes again anyway. */
const MAX_EDGE = 1600;

/**
 * Resize in the browser before uploading. This keeps the request far below the
 * platform body limit and turns an iPhone HEIC into a JPEG the server accepts.
 * It is a convenience only: the server re-encodes again and strips metadata.
 */
export async function resizeForUpload(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const context = canvas.getContext("2d");
      if (!context) return file;

      context.drawImage(bitmap, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.85),
      );
      return blob ?? file;
    } finally {
      bitmap.close();
    }
  } catch {
    // A format this browser cannot decode still goes to the server, which
    // answers with a clear message if it cannot read it either.
    return file;
  }
}
