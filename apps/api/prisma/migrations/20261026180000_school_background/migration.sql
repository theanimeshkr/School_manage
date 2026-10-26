-- Institution branding image reference. Existing schools keep a null background.
ALTER TYPE "FileProvider" ADD VALUE IF NOT EXISTS 'LOCAL';

ALTER TABLE "School" ADD COLUMN "backgroundFileId" TEXT;

CREATE UNIQUE INDEX "School_backgroundFileId_key" ON "School"("backgroundFileId");

ALTER TABLE "School"
  ADD CONSTRAINT "School_backgroundFileId_fkey"
  FOREIGN KEY ("backgroundFileId") REFERENCES "FileObject"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
