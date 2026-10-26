import { prisma } from "../../db.js";
import { AppError } from "../../http/errors.js";
import { createStoragePort, type StoragePort } from "../../integrations/storage/port.js";

const MAX_BYTES = 1_500_000;

const MIME_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

function matchesMagic(bytes: Buffer, mime: string) {
  if (mime === "image/jpeg") return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/png") {
    return bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mime === "image/webp") {
    return (
      bytes.length > 12 &&
      bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
      bytes.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

export function decodeBrandingImage(input: { dataBase64: string; mime: string }) {
  const mime = input.mime.toLowerCase();
  const extension = MIME_EXT[mime];
  if (!extension) {
    throw new AppError(400, "Use a JPEG, PNG, or WebP image", "invalid_image");
  }
  let bytes: Buffer;
  try {
    bytes = Buffer.from(input.dataBase64, "base64");
  } catch {
    throw new AppError(400, "Image data is not valid", "invalid_image");
  }
  if (bytes.length === 0 || bytes.length > MAX_BYTES) {
    throw new AppError(400, "Image must be under 1.5 MB", "invalid_image");
  }
  if (!matchesMagic(bytes, mime)) {
    throw new AppError(400, "File contents do not match the image type", "invalid_image");
  }
  return { bytes, mime, extension };
}

async function loadSchool(schoolId: string) {
  return prisma.school.findUniqueOrThrow({
    where: { id: schoolId },
    include: { backgroundFile: true },
  });
}

export async function getBranding(schoolId: string) {
  const school = await loadSchool(schoolId);
  if (!school.backgroundFile || school.backgroundFile.schoolId !== schoolId) {
    return { configured: false as const, updatedAt: school.updatedAt.toISOString() };
  }
  return {
    configured: true as const,
    mime: school.backgroundFile.mime,
    updatedAt: school.updatedAt.toISOString(),
  };
}

export async function readBrandingImage(schoolId: string, storage: StoragePort = createStoragePort()) {
  const school = await loadSchool(schoolId);
  const file = school.backgroundFile;
  if (!file || file.schoolId !== schoolId) {
    throw new AppError(404, "No background image", "not_found");
  }
  const bytes = await storage.read(file.externalId);
  return { bytes, mime: file.mime };
}

async function removeFileIfUnused(
  file: { id: string; externalId: string },
  storage: StoragePort,
) {
  const stillReferenced = await prisma.school.count({ where: { backgroundFileId: file.id } });
  if (stillReferenced > 0) return;
  const sharedKey = await prisma.fileObject.count({
    where: { externalId: file.externalId, id: { not: file.id } },
  });
  await prisma.fileObject.delete({ where: { id: file.id } }).catch(() => undefined);
  if (sharedKey === 0) await storage.delete(file.externalId);
}

export async function setBranding(
  schoolId: string,
  userId: string,
  image: { dataBase64: string; mime: string },
  storage: StoragePort = createStoragePort(),
) {
  const decoded = decodeBrandingImage(image);
  const current = await loadSchool(schoolId);
  const stored = await storage.put({
    schoolId,
    bytes: decoded.bytes,
    extension: decoded.extension,
  });
  const created = await prisma.fileObject.create({
    data: {
      schoolId,
      provider: stored.provider,
      externalId: stored.externalId,
      mime: decoded.mime,
      sizeBytes: decoded.bytes.length,
      uploadedBy: userId,
    },
  });
  await prisma.school.update({
    where: { id: schoolId },
    data: { backgroundFileId: created.id },
  });
  if (current.backgroundFile && current.backgroundFile.id !== created.id) {
    await removeFileIfUnused(current.backgroundFile, storage);
  }
  return getBranding(schoolId);
}

export async function clearBranding(schoolId: string, storage: StoragePort = createStoragePort()) {
  const current = await loadSchool(schoolId);
  if (!current.backgroundFile) return getBranding(schoolId);
  await prisma.school.update({
    where: { id: schoolId },
    data: { backgroundFileId: null },
  });
  await removeFileIfUnused(current.backgroundFile, storage);
  return getBranding(schoolId);
}
