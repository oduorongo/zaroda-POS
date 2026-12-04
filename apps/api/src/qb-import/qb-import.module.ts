import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { QbposImportController } from './qbpos-import.controller';
import { QbposImportService } from './qbpos-import.service';

@Module({
  imports: [CatalogModule],
  controllers: [QbposImportController],
  providers: [QbposImportService],
})
export class QbImportModule {}
