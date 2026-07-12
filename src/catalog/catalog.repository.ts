import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import {
  CorporateCompany,
  Course,
  DrivingCategory,
  DrivingStage,
  ProductCategory,
  StudyMode,
} from '../database/entities/catalog.entities';
import { Branch } from '../database/entities/identity.entities';
import { Instructor, InstructorCommissionApproval, Vehicle } from '../database/entities/people.entities';

// All catalog persistence behind one seam; CatalogService keeps the shaping.
@Injectable()
export class CatalogRepository {
  constructor(
    @InjectRepository(Branch) private readonly branchRepo: Repository<Branch>,
    @InjectRepository(Course) private readonly courseRepo: Repository<Course>,
    @InjectRepository(ProductCategory) private readonly productCategoryRepo: Repository<ProductCategory>,
    @InjectRepository(DrivingCategory) private readonly drivingCategoryRepo: Repository<DrivingCategory>,
    @InjectRepository(DrivingStage) private readonly drivingStageRepo: Repository<DrivingStage>,
    @InjectRepository(StudyMode) private readonly studyModeRepo: Repository<StudyMode>,
    @InjectRepository(CorporateCompany)
    private readonly corporateCompanyRepo: Repository<CorporateCompany>,
    @InjectRepository(Instructor) private readonly instructorRepo: Repository<Instructor>,
    @InjectRepository(InstructorCommissionApproval)
    private readonly commissionApprovalRepo: Repository<InstructorCommissionApproval>,
    @InjectRepository(Vehicle) private readonly vehicleRepo: Repository<Vehicle>,
  ) {}

  findActiveBranches(organizationId: string): Promise<Branch[]> {
    return this.branchRepo.find({
      where: { organizationId, isActive: true },
      order: { name: 'ASC' },
    });
  }

  findBranchById(organizationId: string, id: string): Promise<Branch | null> {
    return this.branchRepo.findOne({ where: { id, organizationId, isActive: true } });
  }

  saveBranch(branch: Branch): Promise<Branch> {
    return this.branchRepo.save(branch);
  }

  findActiveCourses(organizationId: string): Promise<Course[]> {
    return this.courseRepo.find({
      where: { organizationId, isActive: true },
      order: { name: 'ASC' },
    });
  }

  findCourseById(organizationId: string, id: string): Promise<Course | null> {
    return this.courseRepo.findOne({ where: { id, organizationId } });
  }

  findInstructors(organizationId: string): Promise<Instructor[]> {
    return this.instructorRepo.find({
      where: { organizationId },
      order: { fullName: 'ASC' },
    });
  }

  findVehicles(organizationId: string): Promise<Vehicle[]> {
    return this.vehicleRepo.find({
      where: { organizationId },
      order: { registrationNumber: 'ASC' },
    });
  }

  findCommissionApprovals(organizationId: string, period: string) {
    return this.commissionApprovalRepo.find({
      where: { organizationId, period },
      order: { approvedAt: 'DESC' },
    });
  }

  findCommissionApproval(organizationId: string, instructorId: string, period: string) {
    return this.commissionApprovalRepo.findOne({ where: { organizationId, instructorId, period } });
  }

  getCommissionApprovalRepo() {
    return this.commissionApprovalRepo;
  }

  findActiveProductCategories(organizationId: string): Promise<ProductCategory[]> {
    // NULL organizationId = shared platform content.
    return this.productCategoryRepo.find({
      where: [
        { organizationId, isActive: true },
        { organizationId: IsNull(), isActive: true },
      ],
      order: { sortOrder: 'ASC' },
    });
  }

  findActiveDrivingCategories(organizationId: string): Promise<DrivingCategory[]> {
    return this.drivingCategoryRepo.find({
      where: { organizationId, isActive: true },
      order: { sortOrder: 'ASC' },
    });
  }

  findActiveStages(organizationId: string): Promise<DrivingStage[]> {
    return this.drivingStageRepo.find({
      where: { organizationId, isActive: true },
      order: { sortOrder: 'ASC' },
    });
  }

  findStageById(organizationId: string, id: string): Promise<DrivingStage | null> {
    return this.drivingStageRepo.findOne({ where: { id, organizationId } });
  }

  findActiveStudyModes(organizationId: string): Promise<StudyMode[]> {
    return this.studyModeRepo.find({
      where: { organizationId, isActive: true },
      order: { sortOrder: 'ASC' },
    });
  }

  findActiveCompanies(organizationId: string): Promise<CorporateCompany[]> {
    return this.corporateCompanyRepo.find({
      where: { organizationId, isActive: true },
      order: { name: 'ASC' },
    });
  }

  findCompanyById(organizationId: string, id: string): Promise<CorporateCompany | null> {
    return this.corporateCompanyRepo.findOne({ where: { id, organizationId } });
  }

  findCourseByIdRaw(id: string): Promise<Course | null> {
    return this.courseRepo.findOne({ where: { id } });
  }

  findAllCourses(organizationId: string): Promise<Course[]> {
    return this.courseRepo.find({
      where: { organizationId },
      order: { name: 'ASC' },
    });
  }

  saveCourse(course: Course): Promise<Course> {
    return this.courseRepo.save(course);
  }

  saveProductCategory(category: ProductCategory): Promise<ProductCategory> {
    return this.productCategoryRepo.save(category);
  }

  findAllProductCategories(organizationId: string): Promise<ProductCategory[]> {
    return this.productCategoryRepo.find({
      where: [
        { organizationId },
        { organizationId: null as any },
      ],
      order: { sortOrder: 'ASC' },
    });
  }

  saveDrivingCategory(category: DrivingCategory): Promise<DrivingCategory> {
    return this.drivingCategoryRepo.save(category);
  }

  saveDrivingStage(stage: DrivingStage): Promise<DrivingStage> {
    return this.drivingStageRepo.save(stage);
  }

  findAllStages(organizationId: string): Promise<DrivingStage[]> {
    return this.drivingStageRepo.find({
      where: { organizationId },
      order: { sortOrder: 'ASC' },
    });
  }

  saveStudyMode(mode: StudyMode): Promise<StudyMode> {
    return this.studyModeRepo.save(mode);
  }

  findAllStudyModes(organizationId: string): Promise<StudyMode[]> {
    return this.studyModeRepo.find({
      where: { organizationId },
      order: { sortOrder: 'ASC' },
    });
  }

  getCourseRepo() {
    return this.courseRepo;
  }

  getProductCategoryRepo() {
    return this.productCategoryRepo;
  }

  getDrivingCategoryRepo() {
    return this.drivingCategoryRepo;
  }

  getDrivingStageRepo() {
    return this.drivingStageRepo;
  }

  getStudyModeRepo() {
    return this.studyModeRepo;
  }

  getInstructorRepo() {
    return this.instructorRepo;
  }

  getVehicleRepo() {
    return this.vehicleRepo;
  }
}
