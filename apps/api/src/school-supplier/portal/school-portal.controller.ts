import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../auth/public.decorator';
import {
  AcceptQuoteDto,
  AcceptPricesDto,
  CancelOrderDto,
  ConfirmReceiptDto,
  RetentionRequestDto,
  DeclineQuoteDto,
  FindSchoolSuppliersDto,
  SchoolHandOverDto,
  SchoolJoinDto,
  SchoolLoginDto,
  StatementQueryDto,
  SubmitSchoolOrderDto,
} from '../dto/school-supplier.dto';
import { CurrentSchool, SchoolAuthGuard, SchoolIdentity } from './school-auth';
import { SchoolAuthService } from './school-auth.service';
import { SchoolPortalService } from './school-portal.service';

// Same tight shape as rider, shopper and tenant sign-in.
const AUTH_THROTTLE = { default: { limit: 5, ttl: 60_000 } };

/** School sign-in. Public. */
@Controller('school-auth')
export class SchoolAuthController {
  constructor(private readonly auth: SchoolAuthService) {}

  /** The business name for the sign-in page; null when the link is wrong or switched off. */
  @Public()
  @Get('portal/:slug')
  portal(@Param('slug') slug: string) {
    return this.auth.portalInfo(slug);
  }

  /** The joining form checks the school's name when it is typed, so a school already here signs in instead of joining twice. */
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('portal/:slug/name-check')
  nameCheck(@Param('slug') slug: string, @Query('name') name = '') {
    return this.auth.nameCheck(slug, name);
  }

  /** A school asks to join this supplier from the joining link; the supplier approves it. */
  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('join')
  join(@Body() dto: SchoolJoinDto) {
    return this.auth.join(dto);
  }

  /** The ZARODA SCHOOL app's "Find my suppliers": every supplier with this phone, proved by one of their PINs. */
  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('find-suppliers')
  @HttpCode(200)
  findSuppliers(@Body() dto: FindSchoolSuppliersDto) {
    return this.auth.findSuppliers(dto);
  }

  /** The school hands its sign-in at each supplier to a new contact person, with each supplier's PIN. */
  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('hand-over')
  @HttpCode(200)
  handOver(@Body() dto: SchoolHandOverDto) {
    return this.auth.handOver(dto);
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: SchoolLoginDto) {
    return this.auth.login(dto);
  }
}

/** What a signed-in school can see and do - school token only. */
@Controller('school-portal')
@Public()
@UseGuards(SchoolAuthGuard)
export class SchoolPortalController {
  constructor(private readonly portal: SchoolPortalService) {}

  @Get('me')
  me(@CurrentSchool() who: SchoolIdentity) {
    return this.portal.me(who);
  }

  @Get('price-list')
  priceList(@CurrentSchool() who: SchoolIdentity) {
    return this.portal.priceList(who);
  }

  @Post('orders')
  submit(
    @CurrentSchool() who: SchoolIdentity,
    @Body() dto: SubmitSchoolOrderDto,
  ) {
    return this.portal.submitOrder(who, dto);
  }

  @Get('orders')
  orders(@CurrentSchool() who: SchoolIdentity) {
    return this.portal.listOrders(who);
  }

  @Get('orders/:id')
  order(
    @CurrentSchool() who: SchoolIdentity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.portal.getOrder(who, id);
  }

  @Post('orders/:id/cancel')
  @HttpCode(200)
  cancel(
    @CurrentSchool() who: SchoolIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelOrderDto,
  ) {
    return this.portal.cancelOrder(who, id, dto.reason);
  }

  /** The school accepts the prices of the items it typed in (and may leave some out). */
  @Post('orders/:id/accept-prices')
  @HttpCode(200)
  acceptPrices(
    @CurrentSchool() who: SchoolIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AcceptPricesDto,
  ) {
    return this.portal.acceptPrices(who, id, dto);
  }

  @Get('deliveries/:id')
  delivery(
    @CurrentSchool() who: SchoolIdentity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.portal.getDelivery(who, id);
  }

  /** The school confirms the goods of one delivery arrived. */
  @Post('deliveries/:id/confirm-received')
  @HttpCode(200)
  confirmReceived(
    @CurrentSchool() who: SchoolIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmReceiptDto,
  ) {
    return this.portal.confirmReceived(who, id, dto);
  }

  /** The school raises the retention held back on an invoice: the supplier is told. */
  @Post('invoices/:id/retention-request')
  @HttpCode(200)
  retentionRequest(
    @CurrentSchool() who: SchoolIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RetentionRequestDto,
  ) {
    return this.portal.requestRetention(who, id, dto);
  }

  @Get('invoices')
  invoices(@CurrentSchool() who: SchoolIdentity) {
    return this.portal.listInvoices(who);
  }

  @Get('invoices/:id')
  invoice(
    @CurrentSchool() who: SchoolIdentity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.portal.getInvoice(who, id);
  }

  @Get('quotes')
  quotes(@CurrentSchool() who: SchoolIdentity) {
    return this.portal.listQuotes(who);
  }

  @Get('quotes/:id')
  quote(
    @CurrentSchool() who: SchoolIdentity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.portal.getQuote(who, id);
  }

  /** The school accepts a quotation: it becomes an order at the quoted prices. */
  @Post('quotes/:id/accept')
  @HttpCode(200)
  acceptQuote(
    @CurrentSchool() who: SchoolIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AcceptQuoteDto,
  ) {
    return this.portal.acceptQuote(who, id, dto);
  }

  @Post('quotes/:id/decline')
  @HttpCode(200)
  declineQuote(
    @CurrentSchool() who: SchoolIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeclineQuoteDto,
  ) {
    return this.portal.declineQuote(who, id, dto);
  }

  @Get('credit-notes')
  creditNotes(@CurrentSchool() who: SchoolIdentity) {
    return this.portal.listCreditNotes(who);
  }

  @Get('credit-notes/:id')
  creditNote(
    @CurrentSchool() who: SchoolIdentity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.portal.getCreditNote(who, id);
  }

  @Get('receipts')
  receipts(@CurrentSchool() who: SchoolIdentity) {
    return this.portal.listReceipts(who);
  }

  @Get('receipts/:id')
  receipt(
    @CurrentSchool() who: SchoolIdentity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.portal.getReceipt(who, id);
  }

  @Get('statement')
  statement(
    @CurrentSchool() who: SchoolIdentity,
    @Query() q: StatementQueryDto,
  ) {
    return this.portal.statement(who, q.from, q.to);
  }
}
