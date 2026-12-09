import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../auth/roles.decorator';
import { QbposImportDto } from './dto/qbpos-import.dto';
import { QbposImportService } from './qbpos-import.service';
import { PaidPlan } from '../common/plans/paid-plan';

@PaidPlan('Switching from QuickBooks')
@Controller('imports/quickbooks-pos')
@Roles(Role.MANAGER, Role.OWNER)
export class QbposImportController {
  constructor(private readonly imports: QbposImportService) {}

  @Post('items')
  @HttpCode(200)
  items(@Body() dto: QbposImportDto) {
    return this.imports.items(dto);
  }

  @Post('customers')
  @HttpCode(200)
  customers(@Body() dto: QbposImportDto) {
    return this.imports.customers(dto);
  }

  @Post('vendors')
  @HttpCode(200)
  vendors(@Body() dto: QbposImportDto) {
    return this.imports.vendors(dto);
  }
}
