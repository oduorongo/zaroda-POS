import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { Public } from '../auth/public.decorator';
import { PlatformAdminAuthGuard } from '../platform-admin/platform-admin-auth.guard';
import { PlatformAuditLogService } from '../platform-admin/platform-audit-log.service';
import { RunImportDto, UndoImportDto } from './dto/data-import.dto';
import { PlatformImportsService } from './platform-imports.service';

interface PlatformAdminRequest extends Request {
  user?: { platformAdminId: string };
}

/** Assisted import: ZARODA staff bring records in for a business. Every call is in the platform audit log. */
@Controller('platform-admin/organizations/:orgId/imports')
@Public()
@UseGuards(PlatformAdminAuthGuard)
export class PlatformImportsController {
  constructor(
    private readonly imports: PlatformImportsService,
    private readonly auditLog: PlatformAuditLogService,
  ) {}

  private log(
    req: PlatformAdminRequest,
    action: string,
    organizationId: string,
    entityId?: string,
  ) {
    return this.auditLog.log({
      platformAdminId: req.user!.platformAdminId,
      action: `platform_admin.${action}`,
      entityType: 'DataImport',
      entityId,
      organizationId,
    });
  }

  @Get()
  async list(
    @Req() req: PlatformAdminRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ) {
    await this.log(req, 'listed_imports', orgId);
    return this.imports.list(orgId, req.user!.platformAdminId);
  }

  @Get('kinds')
  async kinds(
    @Req() req: PlatformAdminRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ) {
    await this.log(req, 'viewed_import_kinds', orgId);
    return this.imports.kinds(orgId, req.user!.platformAdminId);
  }

  @Get('templates/:kind')
  async template(
    @Req() req: PlatformAdminRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('kind') kind: string,
  ) {
    const t = await this.imports.template(
      orgId,
      req.user!.platformAdminId,
      kind,
    );
    return new StreamableFile(t.buffer, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="${t.fileName}"`,
    });
  }

  @Get(':id/file')
  async file(
    @Req() req: PlatformAdminRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const f = await this.imports.file(orgId, req.user!.platformAdminId, id);
    await this.log(req, 'downloaded_import_file', orgId, id);
    return new StreamableFile(f.content, {
      type: 'application/octet-stream',
      disposition: `attachment; filename="${f.fileName.replace(/[^\w.\- ]/g, '_')}"`,
    });
  }

  @Post(':id/undo')
  @HttpCode(200)
  async undo(
    @Req() req: PlatformAdminRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UndoImportDto,
  ) {
    const out = await this.imports.undo(
      orgId,
      req.user!.platformAdminId,
      id,
      dto.reason,
    );
    await this.log(req, 'undid_assisted_import', orgId, id);
    return out;
  }

  @Post(':kind')
  @HttpCode(200)
  async run(
    @Req() req: PlatformAdminRequest,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('kind') kind: string,
    @Body() dto: RunImportDto,
  ) {
    const out = await this.imports.run(
      orgId,
      req.user!.platformAdminId,
      kind,
      dto,
    );
    await this.log(
      req,
      out.import ? 'assisted_import' : 'checked_assisted_import',
      orgId,
      out.import?.id,
    );
    return out;
  }
}
