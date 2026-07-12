import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { IsEnum, IsISO8601, IsOptional, IsUUID } from 'class-validator';
import { LessonType } from '../database/enums';
import { ScheduleService } from './schedule.service';

class CreateLessonDto {
  @IsUUID()
  enrollment_id: string;

  @IsOptional()
  @IsUUID()
  instructor_id?: string;

  @IsOptional()
  @IsUUID()
  vehicle_id?: string;

  @IsOptional()
  @IsEnum(LessonType)
  lesson_type?: LessonType;

  @IsISO8601()
  scheduled_start: string;

  @IsISO8601()
  scheduled_end: string;
}

@Controller('schedule')
export class ScheduleController {
  constructor(private readonly schedule: ScheduleService) {}

  @Get('today')
  today(@Query('branch_id') branchId?: string) {
    return this.schedule.listToday(branchId);
  }

  @Post('lessons')
  async create(@Body() dto: CreateLessonDto) {
    const lesson = await this.schedule.createLesson({
      enrollmentId: dto.enrollment_id,
      instructorId: dto.instructor_id,
      vehicleId: dto.vehicle_id,
      lessonType: dto.lesson_type,
      scheduledStart: dto.scheduled_start,
      scheduledEnd: dto.scheduled_end,
    });
    return { id: lesson.id, status: lesson.status };
  }
}
