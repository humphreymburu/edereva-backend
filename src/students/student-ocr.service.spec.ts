import { StudentOcrService } from './student-ocr.service';

describe('StudentOcrService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('fails clearly when the OCR provider is not configured', async () => {
    const service = new StudentOcrService({ get: jest.fn(() => undefined) } as any);
    await expect(service.extract({ image_base64: 'abc', mime_type: 'image/png' })).rejects.toThrow(/not configured/i);
  });

  it('returns normalized identity fields from the provider', async () => {
    const config = { get: jest.fn((key: string) => key === 'OCR_GATEWAY_URL' ? 'https://ocr.test' : 'secret') };
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ full_name: 'Jane Doe', national_id: '12345678', kra_pin: 'A123456789Z' }),
    } as any);
    const service = new StudentOcrService(config as any);
    await expect(service.extract({ image_base64: 'abc', mime_type: 'image/jpeg' })).resolves.toEqual({
      full_name: 'Jane Doe', national_id: '12345678', kra_pin: 'A123456789Z',
    });
  });
});
