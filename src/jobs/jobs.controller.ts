import { Controller, Get, Post, Body, Param, Query, UseGuards, UsePipes } from '@nestjs/common';
import { JobsService } from './jobs.service';
import { CreateJobDto, createJobSchema, JobQueryDto, jobQuerySchema } from './dto/create-job.dto';
import { AuthGuard } from '../common/guards/auth.guard';
import { ZodValidationPipe } from '../common/pipes/validation.pipe';

@Controller('jobs')
@UseGuards(AuthGuard)
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Post()
  @UsePipes(new ZodValidationPipe(createJobSchema))
  enqueue(@Body() createJobDto: CreateJobDto) {
    return this.jobsService.enqueue(createJobDto);
  }

  @Get()
  @UsePipes(new ZodValidationPipe(jobQuerySchema))
  findAll(@Query() query: JobQueryDto) {
    return this.jobsService.listJobs(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.jobsService.getJob(id);
  }
}
