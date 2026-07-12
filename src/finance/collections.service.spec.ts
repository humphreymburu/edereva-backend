import { CollectionsService } from './collections.service';

describe('CollectionsService debtor reminders', () => {
  function harness(send: jest.Mock) {
    const student = { id: 'student-1', organizationId: 'org-1', fullName: 'Jane Doe', phone: '254700000001' };
    const saved: any[] = [];
    const reminderRepo = {
      create: (value: any) => ({ id: 'reminder-1', ...value }),
      save: jest.fn(async (value: any) => { saved.push({ ...value }); return value; }),
    };
    const dataSource = {
      getRepository: jest.fn((target: any) => target.name === 'Student'
        ? { findOneBy: jest.fn(async () => student) }
        : reminderRepo),
    };
    const service = new CollectionsService(
      { requireOrgId: () => 'org-1' } as any,
      {} as any,
      {} as any,
      dataSource as any,
      {} as any,
      { send } as any,
    );
    return { service, saved, reminderRepo };
  }

  it('marks a reminder sent only after provider confirmation', async () => {
    const { service, saved } = harness(jest.fn(async () => ({ reference: 'sms-123' })));
    await expect(service.sendDebtorReminder('student-1')).resolves.toEqual({
      success: true,
      message: 'Reminder sent to student',
    });
    expect(saved.at(-1)).toMatchObject({ status: 'sent', providerReference: 'sms-123' });
  });

  it('persists a failed attempt and propagates the provider error', async () => {
    const { service, saved } = harness(jest.fn(async () => { throw new Error('provider offline'); }));
    await expect(service.sendDebtorReminder('student-1')).rejects.toThrow('provider offline');
    expect(saved.at(-1)).toMatchObject({ status: 'failed', failureReason: 'provider offline' });
  });
});
