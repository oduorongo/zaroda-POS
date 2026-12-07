-- CreateTable
CREATE TABLE "data_import_files" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "importId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "content" BYTEA NOT NULL,
    "deleteAfter" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "data_import_files_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "data_import_files_importId_key" ON "data_import_files"("importId");

-- CreateIndex
CREATE INDEX "data_import_files_organizationId_deleteAfter_idx" ON "data_import_files"("organizationId", "deleteAfter");

-- AddForeignKey
ALTER TABLE "data_import_files" ADD CONSTRAINT "data_import_files_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_import_files" ADD CONSTRAINT "data_import_files_importId_fkey" FOREIGN KEY ("importId") REFERENCES "data_imports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

