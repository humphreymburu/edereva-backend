import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CommonModule } from '../common/common.module';
import { Enrollment, Instructor, Vehicle } from '../database/entities/people.entities';
import { Lesson } from '../database/entities/scheduling.entities';
import { LessonsRepository } from './lessons.repository';
import { ScheduleController } from './schedule.controller';
import { ScheduleService } from './schedule.service';

@Module({
  imports: [CommonModule, TypeOrmModule.forFeature([Lesson, Enrollment, Instructor, Vehicle])],
  controllers: [ScheduleController],
  providers: [LessonsRepository, ScheduleService],
  exports: [ScheduleService],
})
export class ScheduleModule {}
