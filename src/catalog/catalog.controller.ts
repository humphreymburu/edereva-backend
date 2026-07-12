import { Controller, Get } from '@nestjs/common';
import { CatalogService } from './catalog.service';

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('branches')
  branches() {
    return this.catalog.branches();
  }

  @Get('courses')
  courses() {
    return this.catalog.courses();
  }

  @Get('instructors')
  instructors() {
    return this.catalog.instructors();
  }

  @Get('vehicles')
  vehicles() {
    return this.catalog.vehicles();
  }
}
