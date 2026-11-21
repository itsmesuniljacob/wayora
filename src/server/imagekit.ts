import ImageKit from "@imagekit/nodejs";

import { errorMeta } from "@/server/log";

/**
 * Server-only ImageKit client for user-uploaded trip covers. Reads
 * IMAGEKIT_PRIVATE_KEY from the environment; never import this from app code.
 */
let client: ImageKit | null = null;

function imagekit(): ImageKit {
  if (!process.env.IMAGEKIT_PRIVATE_KEY) throw new Error("IMAGEKIT_PRIVATE_KEY is not set");
  client ??= new ImageKit();
  return client;
}

/**
 * Resize on upload so ImageKit stores a small copy instead of the phone's full
 * original: at most 2000px on the longest side (aspect kept), 80% quality.
 * Pre-transformations run synchronously for images.
 */
const STORE_TRANSFORM = "w-2000,h-2000,c-at_max,q-80";

const COVER_FOLDER = "/trip-covers";

export async function uploadTripCover(file: File) {
  const uploaded = await imagekit().files.upload({
    file,
    fileName: "cover.jpg",
    folder: COVER_FOLDER,
    useUniqueFileName: true,
    transformation: { pre: STORE_TRANSFORM },
  });
  if (!uploaded.fileId || !uploaded.url) throw new Error("ImageKit upload returned no file");
  return {
    fileId: uploaded.fileId,
    url: uploaded.url,
    width: uploaded.width ?? null,
    height: uploaded.height ?? null,
  };
}

/** Best-effort cleanup of a cover that's no longer used; failures are only logged. */
export async function deleteTripCover(fileId: string): Promise<void> {
  try {
    await imagekit().files.delete(fileId);
  } catch (error) {
    console.error("Failed to delete ImageKit cover", errorMeta(error));
  }
}
