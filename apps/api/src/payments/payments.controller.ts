import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { Public } from '../auth/public.decorator';
import { Roles } from '../auth/roles.decorator';
import { ConnectMpesaDto, ConnectTumaDto, SetGatewayDto } from '../online-store/dto/update-online-store.dto';
import { PaymentsService } from './payments.service';
import { PosPaymentSettingsService } from './pos-payment-settings.service';
import { InitiateMpesaDto } from './dto/initiate-mpesa.dto';

// Each connect attempt calls Tuma or Safaricom - throttled so it can't be used to hammer them or guess keys.
const CONNECT_THROTTLE = { default: { limit: 5, ttl: 60_000 } };

@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly settings: PosPaymentSettingsService,
  ) {}

  @Post('mpesa/initiate')
  initiateMpesa(@Body() dto: InitiateMpesaDto) {
    return this.payments.initiateMpesa(dto);
  }

  @Get('mpesa/status/:checkoutRequestId')
  getMpesaStatus(@Param('checkoutRequestId') checkoutRequestId: string) {
    return this.payments.getMpesaStatus(checkoutRequestId);
  }

  // The business's own M-Pesa for the till: owner/manager only, keys are never returned.
  @Roles(Role.OWNER, Role.MANAGER)
  @Get('mpesa/settings')
  getSettings() {
    return this.settings.get();
  }

  @Roles(Role.OWNER, Role.MANAGER)
  @Throttle(CONNECT_THROTTLE)
  @Post('mpesa/tuma')
  connectTuma(@Body() dto: ConnectTumaDto) {
    return this.settings.connectTuma(dto);
  }

  @Roles(Role.OWNER, Role.MANAGER)
  @Delete('mpesa/tuma')
  disconnectTuma() {
    return this.settings.disconnectTuma();
  }

  @Roles(Role.OWNER, Role.MANAGER)
  @Throttle(CONNECT_THROTTLE)
  @Post('mpesa/daraja')
  connectMpesa(@Body() dto: ConnectMpesaDto) {
    return this.settings.connectMpesa(dto);
  }

  @Roles(Role.OWNER, Role.MANAGER)
  @Delete('mpesa/daraja')
  disconnectMpesa() {
    return this.settings.disconnectMpesa();
  }

  @Roles(Role.OWNER, Role.MANAGER)
  @Post('mpesa/gateway')
  setGateway(@Body() dto: SetGatewayDto) {
    return this.settings.setGateway(dto.gateway);
  }

  // Safaricom's webhook - unauthenticated by nature (see
  // PaymentsService.handleMpesaCallback for how tenant context is derived
  // from the URL instead of a JWT). Throttled the same way other
  // unauthenticated write endpoints are.
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('mpesa/callback/:organizationId')
  mpesaCallback(
    @Param('organizationId') organizationId: string,
    @Body() body: unknown,
  ) {
    return this.payments.handleMpesaCallback(
      organizationId,
      body as Parameters<PaymentsService['handleMpesaCallback']>[1],
    );
  }

  // Tuma's webhook for a till push: public, but the address carries a secret token for that one request.
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('mpesa/tuma-callback/:organizationId/:id/:token')
  @HttpCode(200)
  tumaCallback(
    @Param('organizationId', ParseUUIDPipe) organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('token') token: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.payments.handleTumaCallback(organizationId, id, token, body);
  }
}
