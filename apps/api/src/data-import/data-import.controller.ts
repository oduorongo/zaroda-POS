import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  StreamableFile,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../auth/roles.decorator';
import { DataImportService } from './data-import.service';
import { RunImportDto, UndoImportDto } from './dto/data-import.dto';

/** Settings > Bring in your records. Owners and managers only, checked here. */
@Controller('imports')
@Roles(Role.MANAGER, Role.OWNER)
export class DataImportController {
  constructor(private readonly imports: DataImportService) {}

  @Get()
  list() {
    return this.imports.list();
  }

  @Get('kinds')
  kinds() {
    return this.imports.kinds();
  }

  @Get('templates/:kind')
  async template(@Param('kind') kind: string) {
    const t = await this.imports.template(kind);
    return new StreamableFile(t.buffer, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="${t.fileName}"`,
    });
  }

  @Get(':id/file')
  async file(@Param('id', ParseUUIDPipe) id: string) {
    const f = await this.imports.file(id);
    return new StreamableFile(f.content, {
      type: 'application/octet-stream',
      disposition: `attachment; filename="${f.fileName.replace(/[^\w.\- ]/g, '_')}"`,
    });
  }

  @Post(':id/undo')
  @HttpCode(200)
  undo(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UndoImportDto) {
    return this.imports.undo(id, dto.reason);
  }

  @Post(':kind')
  @HttpCode(200)
  run(@Param('kind') kind: string, @Body() dto: RunImportDto) {
    return this.imports.run(kind, dto);
  }
}
