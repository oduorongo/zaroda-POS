import { Module } from '@nestjs/common';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';
import { InstallationsController } from './installations.controller';
import { InstallationsService } from './installations.service';
import { InventoryModule } from '../inventory/inventory.module';
import { CustomersModule } from '../customers/customers.module';
import { RecipesModule } from '../recipes/recipes.module';

@Module({
  imports: [InventoryModule, CustomersModule, RecipesModule],
  controllers: [SalesController, InstallationsController],
  providers: [SalesService, InstallationsService],
  // Exported so RestaurantModule (and future vertical modules) can call
  // into sale completion directly, per DESIGN.md §3's "modules depend on
  // core" rule - not previously needed since nothing outside this module
  // called SalesService before Phase 4.
  exports: [SalesService],
})
export class SalesModule {}
