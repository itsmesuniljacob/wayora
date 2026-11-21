import { z } from "zod";

import { requireUserId } from "@/server/auth";
import { ApiError, notFound, withApi } from "@/server/http";
import { deleteTripCover, uploadTripCover } from "@/server/imagekit";
import { errorMeta } from "@/server/log";
import { getCustomCoverForUser, setCustomCoverForUser } from "@/server/repositories/trips";

/** The app compresses photos before upload; this caps what the server will accept. */
const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/heic", "image/heif", "image/webp"]);

/**
 * API routes run on the server, where `request.formData()` returns the web
 * FormData. The project's global types come from React Native's FormData,
 * which has no `get`, so describe the one method used here.
 */
type ServerFormData = { get(name: string): unknown };

async function readForm(request: Request): Promise<ServerFormData | null> {
  try {
    return (await request.formData()) as unknown as ServerFormData;
  } catch {
    return null;
  }
}

/**
 * Replaces the trip's cover with an uploaded photo (owner only).
 * Body: multipart form with a `file` field. The photo is uploaded to ImageKit,
 * resized there before storage, and the previous custom cover is removed.
 */
export const POST = withApi<Record<string, string>>(async (request, params) => {
  const userId = await requireUserId(request);
  const id = z.uuid().safeParse(params.id);
  if (!id.success) throw notFound();

  const previous = await getCustomCoverForUser(userId, id.data);
  if (previous === undefined) throw notFound();

  const form = await readForm(request);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    throw new ApiError(422, "invalid_file", "Choose a photo to upload.", { fields: { file: "Required" } });
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new ApiError(422, "invalid_file", "That file type isn’t supported. Choose a JPEG, PNG or HEIC photo.", {
      fields: { file: "Unsupported type" },
    });
  }
  if (file.size > MAX_BYTES) {
    throw new ApiError(422, "file_too_large", "That photo is too large. Choose one under 10 MB.", {
      fields: { file: "Too large" },
    });
  }

  let cover: Awaited<ReturnType<typeof uploadTripCover>>;
  try {
    cover = await uploadTripCover(file);
  } catch (error) {
    console.error("ImageKit cover upload failed", { tripId: id.data, ...errorMeta(error) });
    throw new ApiError(503, "upload_failed", "We couldn’t upload your photo. Please try again.");
  }

  const saved = await setCustomCoverForUser(userId, id.data, cover);
  if (!saved) {
    // The trip was deleted while uploading; don't leave the file behind.
    await deleteTripCover(cover.fileId);
    throw notFound();
  }
  if (previous) await deleteTripCover(previous.fileId);

  return Response.json({ customCoverUrl: cover.url });
});
