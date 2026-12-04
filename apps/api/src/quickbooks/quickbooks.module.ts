import { Module } from '@nestjs/common';
import { QboClient } from './qbo.client';
import { QuickbooksController } from './quickbooks.controller';
import { QuickbooksScheduler } from './quickbooks.scheduler';
import { QuickbooksService } from './quickbooks.service';

@Module({
  controllers: [QuickbooksController],
  providers: [QboClient, QuickbooksService, QuickbooksScheduler],
})
export class QuickbooksModule {}
