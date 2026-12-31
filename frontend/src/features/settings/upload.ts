import {
  MEDIA_UPLOAD_URL,
  type MediaKind,
} from "@guffin/shared/features/settings/media";

const QUALITY = 0.86;

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}

function cropOf({ height, width }: ImageBitmap, square: boolean) {
  if (!square) return { sh: height, sw: width, sx: 0, sy: 0 };
  const side = Math.min(width, height);
  return {
    sh: side,
    sw: side,
    sx: (width - side) / 2,
    sy: (height - side) / 2,
  };
}

export async function prepareImage(
  file: File,
  { maxEdge, square = false }: { maxEdge: number; square?: boolean },
): Promise<Blob> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  try {
    const { sh, sw, sx, sy } = cropOf(bitmap, square);
    const scale = Math.min(1, maxEdge / Math.max(sw, sh));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser can't prepare the image");
    context.imageSmoothingQuality = "high";
    context.drawImage(
      bitmap,
      sx,
      sy,
      sw,
      sh,
      0,
      0,
      canvas.width,
      canvas.height,
    );

    const webp = await encode(canvas, "image/webp");
    if (webp?.type === "image/webp") return webp;
    const jpeg = await encode(canvas, "image/jpeg");
    if (!jpeg) throw new Error("This browser can't prepare the image");
    return jpeg;
  } finally {
    bitmap.close();
  }
}

export async function uploadImage(
  kind: MediaKind,
  image: Blob,
): Promise<{ url: string } | { error: string }> {
  const response = await fetch(`${MEDIA_UPLOAD_URL}?kind=${kind}`, {
    body: image,
    headers: { "content-type": image.type },
    method: "POST",
  }).catch(() => null);
  const payload: { error?: unknown; url?: unknown } | null = response
    ? await response.json().catch(() => null)
    : null;
  if (response?.ok && typeof payload?.url === "string") {
    return { url: payload.url };
  }
  return {
    error:
      typeof payload?.error === "string"
        ? payload.error
        : "Couldn't upload your image. Please try again",
  };
}
