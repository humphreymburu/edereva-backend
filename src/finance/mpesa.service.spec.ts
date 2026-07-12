import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { MpesaTxStatus, PaymentStatus, PublicRecordStatus } from '../database/enums';
import { MpesaTransaction, Payment } from '../database/entities/finance.entities';
import {
  PublicApplication,
  PublicApplicationContact,
} from '../database/entities/public-intake.entities';
import { PublicApplicationsRepository } from '../public-intake/public-intake.repositories';
import { MpesaTransactionsRepository, PaymentsRepository } from './finance.repositories';
import { MPESA_GATEWAY } from './mpesa.gateway';
import { MpesaService } from './mpesa.service';
import { PaymentsProcessingService } from './payments-processing.service';

// Daraja callback fixture (sandbox shape) — success unless overridden.
function darajaCallback(overrides: { resultCode?: number; checkoutRequestId?: string; receipt?: string } = {}) {
  const { resultCode = 0, checkoutRequestId = 'ws_CO_TEST_1', receipt = 'SGR7TESTOK' } = overrides;
  return {
    Body: {
      stkCallback: {
        MerchantRequestID: 'mr-1',
        CheckoutRequestID: checkoutRequestId,
        ResultCode: resultCode,
        ResultDesc: resultCode === 0 ? 'The service request is processed successfully.' : 'Request cancelled by user',
        ...(resultCode === 0
          ? {
              CallbackMetadata: {
                Item: [
                  { Name: 'Amount', Value: 1000 },
                  { Name: 'MpesaReceiptNumber', Value: receipt },
                  { Name: 'PhoneNumber', Value: 254712000111 },
                ],
              },
            }
          : {}),
      },
    },
  };
}

describe('MpesaService', () => {
  let service: MpesaService;
  let txRepo: any;
  let paymentRepo: any;
  let appRepo: any;
  let gateway: any;
  let paymentsProcessing: any;
  let tx: MpesaTransaction;
  let app: PublicApplication;

  beforeEach(async () => {
    tx = {
      id: 'tx-1',
      organizationId: 'org-1',
      branchId: 'br-1',
      publicApplicationId: 'app-1',
      enrollmentId: null,
      checkoutRequestId: 'ws_CO_TEST_1',
      idempotencyKey: 'idem-1',
      phone: '254712000111',
      amountKes: '1000.00',
      status: MpesaTxStatus.PENDING,
      mpesaReceiptNumber: null,
      completedAt: null,
    } as unknown as MpesaTransaction;

    app = {
      id: 'app-1',
      organizationId: 'org-1',
      status: PublicRecordStatus.PAYMENT_REQUESTED,
      amountPaidKes: '0.00',
      minimumRequiredKes: '1000.00',
      feeKes: '1000.00',
    } as unknown as PublicApplication;

    txRepo = {
      findOne: jest.fn(async ({ where }: any) =>
        where.checkoutRequestId === tx.checkoutRequestId &&
        (!where.organizationId || where.organizationId === tx.organizationId)
          ? tx
          : null,
      ),
      // Snapshot the status at call time: the service mutates and re-saves
      // the same object, so inspecting mock.calls later would see only the
      // final state.
      savedStatuses: [] as string[],
      save: jest.fn(async (e: any) => {
        txRepo.savedStatuses.push(e.status);
        return e;
      }),
      create: jest.fn((e: any) => ({ ...e, id: 'tx-' + Date.now() })),
    };
    paymentRepo = {
      create: jest.fn((e: any) => e),
      save: jest.fn(async (e: any) => ({ ...e, id: 'pay-1' })),
    };
    appRepo = {
      findOne: jest.fn(async () => app),
      save: jest.fn(async (e: any) => e),
    };
    gateway = {
      stkPush: jest.fn(async () => ({ merchantRequestId: 'mr-1', checkoutRequestId: 'ws_CO_TEST_1' })),
    };
    paymentsProcessing = {
      validateEnrollmentForPayment: jest.fn(),
      processSuccessfulPayment: jest.fn(),
      getEnrollmentStatus: jest.fn().mockResolvedValue(null),
    };

    const module = await Test.createTestingModule({
      providers: [
        MpesaService,
        // The service depends on the repository seams; the seams wrap the raw
        // entity-repo mocks below.
        MpesaTransactionsRepository,
        PaymentsRepository,
        PublicApplicationsRepository,
        { provide: getRepositoryToken(MpesaTransaction), useValue: txRepo },
        { provide: getRepositoryToken(Payment), useValue: paymentRepo },
        { provide: getRepositoryToken(PublicApplication), useValue: appRepo },
        { provide: getRepositoryToken(PublicApplicationContact), useValue: {} },
        { provide: MPESA_GATEWAY, useValue: gateway },
        {
          provide: PaymentsProcessingService,
          useValue: paymentsProcessing,
        },
      ],
    }).compile();

    service = module.get(MpesaService);
  });

  describe('initiateStk', () => {
    it('normalizes the phone before calling the gateway', async () => {
      await service.initiateStk({
        organizationId: 'org-1',
        publicApplicationId: 'app-1',
        phone: '0712000111',
        amountKes: '1000.00',
      });
      expect(gateway.stkPush).toHaveBeenCalledWith(
        expect.objectContaining({ phone: '254712000111' }),
      );
    });

    it('records the transaction as pending with gateway ids', async () => {
      const result = await service.initiateStk({
        organizationId: 'org-1',
        publicApplicationId: 'app-1',
        phone: '254712000111',
        amountKes: '1000.00',
      });
      expect(result.status).toBe(MpesaTxStatus.PENDING);
      expect(result.checkoutRequestId).toBe('ws_CO_TEST_1');
      // Saved at least twice: initiated first, pending after gateway accepts.
      expect(txRepo.savedStatuses[0]).toBe(MpesaTxStatus.INITIATED);
      expect(txRepo.savedStatuses[txRepo.savedStatuses.length - 1]).toBe(MpesaTxStatus.PENDING);
    });

    it('rejects a non-positive amount', async () => {
      await expect(
        service.initiateStk({
          organizationId: 'org-1',
          phone: '254712000111',
          amountKes: '0.00',
        }),
      ).rejects.toThrow();
    });
  });

  describe('handleCallback', () => {
    it('records a success exactly once: payment created, tx success, app paid', async () => {
      const result = await service.handleCallback(darajaCallback());

      expect(result.recorded).toBe(true);
      expect(tx.status).toBe(MpesaTxStatus.SUCCESS);
      expect(tx.mpesaReceiptNumber).toBe('SGR7TESTOK');
      expect(paymentRepo.save).toHaveBeenCalledTimes(1);
      const payment = paymentRepo.save.mock.calls[0][0];
      expect(payment.status).toBe(PaymentStatus.COMPLETED);
      expect(payment.amountKes).toBe('1000.00');
      expect(payment.mpesaTransactionId).toBe('tx-1');
      // App reached the threshold → paid, with the amount accumulated.
      expect(app.amountPaidKes).toBe('1000.00');
      expect(app.status).toBe(PublicRecordStatus.PAID);
    });

    it('is idempotent: a duplicate callback records nothing twice', async () => {
      await service.handleCallback(darajaCallback());
      const second = await service.handleCallback(darajaCallback());

      expect(second.recorded).toBe(false);
      expect(second.reason).toBe('already_processed');
      expect(paymentRepo.save).toHaveBeenCalledTimes(1);
      expect(app.amountPaidKes).toBe('1000.00'); // not 2000.00
    });

    it('marks a cancelled STK as failed and keeps the application retryable', async () => {
      const result = await service.handleCallback(darajaCallback({ resultCode: 1032 }));

      expect(result.recorded).toBe(true);
      expect(tx.status).toBe(MpesaTxStatus.FAILED);
      expect(paymentRepo.save).not.toHaveBeenCalled();
      // Failure is NOT success and NOT terminal for the application.
      expect(app.status).toBe(PublicRecordStatus.PAYMENT_PENDING);
    });

    it('does not throw on an unknown CheckoutRequestID (Daraja must get a 200)', async () => {
      const result = await service.handleCallback(
        darajaCallback({ checkoutRequestId: 'ws_CO_UNKNOWN' }),
      );
      expect(result.recorded).toBe(false);
      expect(result.reason).toBe('unknown_checkout_request');
      expect(paymentRepo.save).not.toHaveBeenCalled();
    });

    it('keeps a partial payment below the minimum as payment_pending, never paid', async () => {
      app.minimumRequiredKes = '5000.00';
      await service.handleCallback(darajaCallback());
      expect(app.amountPaidKes).toBe('1000.00');
      expect(app.status).toBe(PublicRecordStatus.PAYMENT_PENDING);
    });

    it('does not expose success when enrollment allocation fails', async () => {
      tx.enrollmentId = 'enr-1';
      tx.publicApplicationId = null;
      paymentsProcessing.processSuccessfulPayment.mockRejectedValue(new Error('database unavailable'));

      const result = await service.handleCallback(darajaCallback());

      expect(result).toEqual({
        recorded: false,
        reason: 'allocation_failed',
        status: MpesaTxStatus.PENDING,
      });
      expect(txRepo.savedStatuses).not.toContain(MpesaTxStatus.SUCCESS);
      expect(paymentRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('getStatus', () => {
    it('exposes the polling shape for the StkStatusChip', async () => {
      tx.status = MpesaTxStatus.SUCCESS;
      tx.mpesaReceiptNumber = 'SGR7TESTOK';
      const status = await service.getStatus('ws_CO_TEST_1', 'org-1');
      expect(status).toEqual(
        expect.objectContaining({
          status: MpesaTxStatus.SUCCESS,
          mpesa_receipt_number: 'SGR7TESTOK',
        }),
      );
    });

    it('throws NotFound for an unknown checkout id', async () => {
      await expect(service.getStatus('nope', 'org-1')).rejects.toThrow();
    });

    it('does not expose status across tenant context', async () => {
      await expect(service.getStatus('ws_CO_TEST_1', 'org-2')).rejects.toThrow();
    });
  });
});
