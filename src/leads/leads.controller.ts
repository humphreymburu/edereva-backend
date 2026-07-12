import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { LeadChannel, LeadStatus } from '../database/enums';
import { LeadsService } from './leads.service';

class CreateLeadDto {
  @IsOptional()
  @IsString()
  full_name?: string;

  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsOptional()
  @IsEnum(LeadChannel)
  channel?: LeadChannel;

  @IsOptional()
  @IsString()
  source_detail?: string;

  @IsOptional()
  @IsUUID()
  branch_id?: string;

  @IsOptional()
  @IsBoolean()
  consent_marketing?: boolean;
}

class UpdateLeadStatusDto {
  @IsEnum(LeadStatus)
  status: LeadStatus;
}

@Controller('leads')
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  @Get()
  list(@Query('status') status?: LeadStatus) {
    return this.leads.list(status);
  }

  @Post()
  create(@Body() dto: CreateLeadDto) {
    return this.leads.create(dto);
  }

  @Patch(':id/status')
  updateStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLeadStatusDto) {
    return this.leads.updateStatus(id, dto.status);
  }
}
