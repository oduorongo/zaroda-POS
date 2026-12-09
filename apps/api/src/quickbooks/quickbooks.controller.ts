import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../auth/roles.decorator';
import {
  ConnectQboDto,
  QboDayParamDto,
  QboSettingsDto,
} from './dto/quickbooks.dto';
import { QuickbooksService } from './quickbooks.service';
import { PaidPlan } from '../common/plans/paid-plan';

const READERS = [Role.MANAGER, Role.OWNER, Role.AUDITOR];
const WRITERS = [Role.MANAGER, Role.OWNER];

/** The link to the business's QuickBooks Online company: owners and managers set it up, auditors see what was sent. */
@PaidPlan('QuickBooks Online')
@Controller('quickbooks')
export class QuickbooksController {
  constructor(private readonly quickbooks: QuickbooksService) {}

  @Roles(...READERS)
  @Get()
  status() {
    return this.quickbooks.status();
  }

  @Roles(...WRITERS)
  @Post('connect/start')
  @HttpCode(200)
  startConnect() {
    return this.quickbooks.startConnect();
  }

  @Roles(...WRITERS)
  @Post('connect')
  @HttpCode(200)
  finishConnect(@Body() dto: ConnectQboDto) {
    return this.quickbooks.finishConnect(dto);
  }

  @Roles(...WRITERS)
  @Delete('connect')
  disconnect() {
    return this.quickbooks.disconnect();
  }

  @Roles(...WRITERS)
  @Get('accounts')
  accounts() {
    return this.quickbooks.qboAccounts();
  }

  @Roles(...WRITERS)
  @Put('settings')
  saveSettings(@Body() dto: QboSettingsDto) {
    return this.quickbooks.saveSettings(dto);
  }

  @Roles(...WRITERS)
  @Post('sync')
  @HttpCode(200)
  sync() {
    return this.quickbooks.syncNow();
  }

  @Roles(...WRITERS)
  @Post('days/:day/resend')
  @HttpCode(200)
  resend(@Param() params: QboDayParamDto) {
    return this.quickbooks.resendDay(params.day);
  }
}
