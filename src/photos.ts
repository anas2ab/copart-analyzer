import { maxPhotoBytes, maxPhotoEdge } from "./config";

export type Photo = { id: string; name: string; blob: Blob; url: string };

/** Shrinks a photo in the browser. Re-encoding also drops its location data. Throws if it cannot be read. */
export async function shrinkPhoto(file: File): Promise<Photo> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxPhotoEdge.value / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  for (const quality of [0.85, 0.7, 0.5]) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (blob && blob.size <= maxPhotoBytes.value) {
      return { id: crypto.randomUUID(), name: file.name, blob, url: URL.createObjectURL(blob) };
    }
  }
  throw new Error("The photo could not be converted");
}
