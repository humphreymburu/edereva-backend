import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { addKes, compareKes } from '../common/money.util';
import { normalizeKenyanPhone } from '../common/phone.util';
import {
  MpesaTxStatus,
  PaymentMethod,
  PaymentStatus,
  PublicRecordStatus,
} from '../database/enums';
import { PublicApplicationsRepository } from '../public-intake/public-intake.repositories';
import { MpesaTransactionsRepository, PaymentsRepository } from './finance.repositories';
import { MPESA_GATEWAY, MpesaGateway } from './mpesa.gateway';
import { PaymentsProcessingService } from './payments-processing.service';

export interface InitiateStkInput {
  organizationId: string;
  publicApplicationId?: string;
  enrollmentId?: string;
  branchId?: string;
  phone: string;
  amountKes: string;
  accountReference?: string;
  idempotencyKey?: string;
}

interface ParsedCallback {
  merchantRequestId: string | null;
  checkoutRequestId: string | null;
  resultCode: number;
  resultDesc: string | null;
  receipt: string | null;
}

const TERMINAL_STATUSES = new Set<MpesaTxStatus>([
  MpesaTxStatus.SUCCESS,
  MpesaTxStatus.FAILED,
  MpesaTxStatus.TIMEOUT,
  MpesaTxStatus.REVERSED,
]);

@Injectable()
export class MpesaService {
  private readonly logger = new Logger(MpesaService.name);

  constructor(
    private readonly txRepo: MpesaTransactionsRepository,
    private readonly paymentsRepo: PaymentsRepository,
    private readonly applicationsRepo: PublicApplicationsRepository,
    private readonly paymentsProcessing: PaymentsProcessingService,
    @Inject(MPESA_GATEWAY)
    private readonly gateway: MpesaGateway,
  ) {}

  async initiateStk(input: InitiateStkInput) {
    if (compareKes(input.amountKes, '0.00') <= 0) {
      throw new BadRequestException('STK amount must be positive');
    }

    // Validate enrollment when present
    if (input.enrollmentId) {
      await this.paymentsProcessing.validateEnrollmentForPayment({
        organizationId: input.organizationId,
        enrollmentId: input.enrollmentId,
        branchId: input.branchId,
        amountKes: input.amountKes,
      });
    }

    const phone = normalizeKenyanPhone(input.phone);
    const tx = await this.txRepo.saveNew({
      organizationId: input.organizationId,
      branchId: input.branchId ?? null,
      publicApplicationId: input.publicApplicationId ?? null,
      enrollmentId: input.enrollmentId ?? null,
      idempotencyKey: input.idempotencyKey ?? randomUUID(),
      phone,
      amountKes: input.amountKes,
      accountReference: input.accountReference ?? randomUUID().slice(0, 12),
      status: MpesaTxStatus.INITIATED,
    });

    const pushed = await this.gateway.stkPush({
      organizationId: input.organizationId,
      phone,
      amountKes: input.amountKes,
      accountReference: input.accountReference ?? tx.id.slice(0, 12),
    });

    tx.merchantRequestId = pushed.merchantRequestId;
    tx.checkoutRequestId = pushed.checkoutRequestId;
    tx.status = MpesaTxStatus.PENDING;
    await this.txRepo.save(tx);

    if (tx.publicApplicationId) {
      const app = await this.applicationsRepo.findById(tx.publicApplicationId, tx.organizationId);
      if (app) {
        app.status = PublicRecordStatus.PAYMENT_REQUESTED;
        app.amountRequestedKes = input.amountKes;
        await this.applicationsRepo.save(app);
      }
    }

    return {
      id: tx.id,
      checkoutRequestId: tx.checkoutRequestId,
      status: tx.status,
    };
  }

  async handleCallback(body: unknown): Promise<{
    recorded: boolean;
    reason?: string;
    status?: MpesaTxStatus;
  }> {
    const parsed = this.parseCallback(body);
    if (!parsed.checkoutRequestId) {
      this.logger.warn('Callback without CheckoutRequestID ignored');
      return { recorded: false, reason: 'malformed_callback' };
    }

    const tx = await this.txRepo.findByCheckoutRequestId(parsed.checkoutRequestId);
    if (!tx) {
      this.logger.warn(`Callback for unknown checkout ${parsed.checkoutRequestId}`);
      return { recorded: false, reason: 'unknown_checkout_request' };
    }
    if (TERMINAL_STATUSES.has(tx.status)) {
      return { recorded: false, reason: 'already_processed', status: tx.status };
    }

    tx.resultCode = parsed.resultCode;
    tx.resultDesc = parsed.resultDesc;
    tx.rawCallback = body;
    tx.completedAt = new Date();

    if (parsed.resultCode === 0) {
      // Process enrollment payment transactionally
      if (tx.enrollmentId) {
        try {
          const result = await this.paymentsProcessing.processSuccessfulPayment(
            tx.organizationId,
            tx.id,
            tx.enrollmentId,
            tx.branchId,
            tx.amountKes,
            parsed.receipt ?? tx.id,
            {
              resultCode: parsed.resultCode,
              resultDesc: parsed.resultDesc,
              raw: body,
              completedAt: tx.completedAt,
            },
          );
          tx.status = MpesaTxStatus.SUCCESS;
          tx.mpesaReceiptNumber = parsed.receipt;
          this.logger.log({
            event: 'enrollment_payment_processed',
            enrollment_id: tx.enrollmentId,
            payment_id: result.paymentId,
            activated: result.enrollmentActivated,
          });
        } catch (err) {
          this.logger.error({
            event: 'enrollment_payment_failed',
            enrollment_id: tx.enrollmentId,
            error: (err as Error).message,
          });
          return { recorded: false, reason: 'allocation_failed', status: MpesaTxStatus.PENDING };
        }
      } else {
        // Public-application path (no enrollment)
        tx.status = MpesaTxStatus.SUCCESS;
        tx.mpesaReceiptNumber = parsed.receipt;
        await this.txRepo.save(tx);
        await this.paymentsRepo.saveNew({
          organizationId: tx.organizationId,
          branchId: tx.branchId,
          publicApplicationId: tx.publicApplicationId,
          enrollmentId: null,
          method: PaymentMethod.MPESA_STK,
          amountKes: tx.amountKes,
          status: PaymentStatus.COMPLETED,
          mpesaTransactionId: tx.id,
          externalReference: parsed.receipt,
          receivedAt: new Date(),
        });

        if (tx.publicApplicationId) {
          await this.applyToApplication(tx.publicApplicationId, tx.organizationId, tx.amountKes);
        }
      }
    } else {
      tx.status = MpesaTxStatus.FAILED;
      await this.txRepo.save(tx);

      if (tx.publicApplicationId) {
        const app = await this.applicationsRepo.findById(tx.publicApplicationId, tx.organizationId);
        if (app && app.status === PublicRecordStatus.PAYMENT_REQUESTED) {
          app.status = PublicRecordStatus.PAYMENT_PENDING;
          await this.applicationsRepo.save(app);
        }
      }
    }

    return { recorded: true, status: tx.status };
  }

  async getStatus(checkoutRequestId: string, organizationId: string) {
    const tx = await this.txRepo.findByCheckoutRequestIdForOrg(checkoutRequestId, organizationId);
    if (!tx) {
      throw new NotFoundException(`No STK transaction for ${checkoutRequestId}`);
    }
    const enrollmentStatus = tx.enrollmentId
      ? await this.paymentsProcessing.getEnrollmentStatus(tx.enrollmentId, organizationId)
      : null;
    return {
      checkout_request_id: tx.checkoutRequestId,
      status: tx.status,
      amount_kes: tx.amountKes,
      mpesa_receipt_number: tx.mpesaReceiptNumber,
      result_desc: tx.resultDesc,
      completed_at: tx.completedAt,
      enrollment_status: enrollmentStatus,
    };
  }

  private async applyToApplication(applicationId: string, organizationId: string, amountKes: string) {
    const app = await this.applicationsRepo.findById(applicationId, organizationId);
    if (!app) return;

    app.amountPaidKes = addKes(app.amountPaidKes, amountKes);
    const threshold = app.minimumRequiredKes ?? app.feeKes;
    if (threshold !== null && compareKes(app.amountPaidKes, threshold) >= 0) {
      app.status = PublicRecordStatus.PAID;
    } else {
      app.status = PublicRecordStatus.PAYMENT_PENDING;
    }
    await this.applicationsRepo.save(app);
  }

  private parseCallback(body: unknown): ParsedCallback {
    const cb = (body as any)?.Body?.stkCallback;
    const items: Array<{ Name: string; Value: unknown }> =
      cb?.CallbackMetadata?.Item ?? [];
    const item = (name: string) => items.find((i) => i.Name === name)?.Value;
    return {
      merchantRequestId: cb?.MerchantRequestID ?? null,
      checkoutRequestId: cb?.CheckoutRequestID ?? null,
      resultCode: typeof cb?.ResultCode === 'number' ? cb.ResultCode : Number(cb?.ResultCode ?? NaN),
      resultDesc: cb?.ResultDesc ?? null,
      receipt: (item('MpesaReceiptNumber') as string | undefined) ?? null,
    };
  }
}
