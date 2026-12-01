import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { InstallationStatus, Role } from '@prisma/client';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { Roles } from '../auth/roles.decorator';
import { InstallationsService } from './installations.service';

class InstallationQueryDto {
  @IsIn(Object.values(InstallationStatus))
  @IsOptional()
  status?: InstallationStatus;

  @IsUUID()
  @IsOptional()
  branchId?: string;
}

class CloseInstallationDto {
  @IsString()
  @IsOptional()
  @MaxLength(500)
  note?: string;
}

/** Marking work done is routine (whoever did or checked it); calling it off is a supervisor's decision. */
@Controller('installations')
export class InstallationsController {
  constructor(private readonly installations: InstallationsService) {}

  @Get()
  list(@Query() q: InstallationQueryDto) {
    return this.installations.list(q.status, q.branchId);
  }

  @Post(':id/done')
  done(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CloseInstallationDto) {
    return this.installations.close(id, 'DONE', dto.note);
  }

  @Post(':id/cancel')
  @Roles(Role.SUPERVISOR, Role.MANAGER, Role.OWNER)
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CloseInstallationDto) {
    return this.installations.close(id, 'CANCELLED', dto.note);
  }
}
