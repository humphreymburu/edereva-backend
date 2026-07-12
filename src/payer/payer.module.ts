import { Module } from '@nestjs/common';
import { CommonModule } from '../common/common.module';
import { PayerAuthGuard } from './payer-auth.guard';
import { PayerController } from './payer.controller';
import { PayerService } from './payer.service';

@Module({
  imports: [CommonModule],
  controllers: [PayerController],
  providers: [PayerService, PayerAuthGuard],
})
export class PayerModule {}
