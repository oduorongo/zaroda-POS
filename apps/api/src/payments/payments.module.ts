import { Global, Module } from '@nestjs/common';
import { OnlineStoreModule } from '../online-store/online-store.module';
import { CashPaymentProcessor } from './cash-payment.processor';
import { MpesaPaymentProcessor } from './mpesa-payment.processor';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PosPaymentSettingsService } from './pos-payment-settings.service';

@Global()
@Module({
  imports: [OnlineStoreModule],
  controllers: [PaymentsController],
  providers: [CashPaymentProcessor, MpesaPaymentProcessor, PaymentsService, PosPaymentSettingsService],
  exports: [CashPaymentProcessor, MpesaPaymentProcessor],
})
export class PaymentsModule {}
