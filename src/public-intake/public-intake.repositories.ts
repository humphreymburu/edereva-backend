import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  CorporateApplicationDriver,
  CorporateDriverUpload,
  PublicApplication,
  PublicApplicationContact,
  PublicEnquiry,
} from '../database/entities/public-intake.entities';

// Shared with FinanceModule: M-Pesa callbacks settle application balances
// through this same seam, so the write path to public_applications is single.
@Injectable()
export class PublicApplicationsRepository {
  constructor(
    @InjectRepository(PublicApplication)
    private readonly appRepo: Repository<PublicApplication>,
    @InjectRepository(PublicApplicationContact)
    private readonly contactRepo: Repository<PublicApplicationContact>,
  ) {}

  findById(id: string, organizationId: string): Promise<PublicApplication | null> {
    return this.appRepo.findOne({
      where: { id, organizationId },
    });
  }

  findByReference(reference: string, organizationId: string): Promise<PublicApplication | null> {
    return this.appRepo.findOne({
      where: [
        { id: reference, organizationId },
        { applicationNumber: reference, organizationId },
      ],
    });
  }

  findRecent(organizationId: string): Promise<PublicApplication[]> {
    return this.appRepo.find({
      where: { organizationId },
      order: { submittedAt: 'DESC', createdAt: 'DESC' },
      take: 100,
    });
  }

  saveNew(data: Partial<PublicApplication>): Promise<PublicApplication> {
    return this.appRepo.save(this.appRepo.create(data));
  }

  save(application: PublicApplication): Promise<PublicApplication> {
    return this.appRepo.save(application);
  }

  saveContact(data: Partial<PublicApplicationContact>): Promise<PublicApplicationContact> {
    return this.contactRepo.save(this.contactRepo.create(data));
  }
}

@Injectable()
export class PublicEnquiriesRepository {
  constructor(
    @InjectRepository(PublicEnquiry)
    private readonly enquiryRepo: Repository<PublicEnquiry>,
  ) {}

  saveNew(data: Partial<PublicEnquiry>): Promise<PublicEnquiry> {
    return this.enquiryRepo.save(this.enquiryRepo.create(data));
  }

  save(enquiry: PublicEnquiry): Promise<PublicEnquiry> {
    return this.enquiryRepo.save(enquiry);
  }

  findById(id: string, organizationId: string): Promise<PublicEnquiry | null> {
    return this.enquiryRepo.findOne({
      where: { id, organizationId },
    });
  }

  findByReference(reference: string, organizationId: string): Promise<PublicEnquiry | null> {
    return this.enquiryRepo.findOne({
      where: [
        { id: reference, organizationId },
        { enquiryNumber: reference, organizationId },
      ],
    });
  }
}

@Injectable()
export class CorporateDriversRepository {
  constructor(
    @InjectRepository(CorporateDriverUpload)
    private readonly uploadRepo: Repository<CorporateDriverUpload>,
    @InjectRepository(CorporateApplicationDriver)
    private readonly driverRepo: Repository<CorporateApplicationDriver>,
  ) {}

  saveUpload(data: Partial<CorporateDriverUpload>): Promise<CorporateDriverUpload> {
    return this.uploadRepo.save(this.uploadRepo.create(data));
  }

  saveDrivers(
    rows: Array<Partial<CorporateApplicationDriver>>,
  ): Promise<CorporateApplicationDriver[]> {
    return this.driverRepo.save(rows.map((r) => this.driverRepo.create(r)));
  }

  findDriversByApplication(
    publicApplicationId: string,
  ): Promise<CorporateApplicationDriver[]> {
    return this.driverRepo.find({
      where: { publicApplicationId },
      order: { rowNumber: 'ASC' },
    });
  }

  findUploadsByApplication(publicApplicationId: string): Promise<CorporateDriverUpload[]> {
    return this.uploadRepo.find({
      where: { publicApplicationId },
      order: { uploadedAt: 'DESC' },
    });
  }
}
