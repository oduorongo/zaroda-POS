import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { PurchasingModule } from '../purchasing/purchasing.module';
import { CoreImportKinds } from './core-kinds';
import { DataImportController } from './data-import.controller';
import { DataImportService } from './data-import.service';
import { ImportFilePurgeService } from './import-file-purge.service';

@Module({
  imports: [CatalogModule, PurchasingModule],
  controllers: [DataImportController],
  providers: [DataImportService, CoreImportKinds, ImportFilePurgeService],
  exports: [DataImportService],
})
export class DataImportModule {}
