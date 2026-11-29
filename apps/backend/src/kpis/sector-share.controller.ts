import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SectorShareResponse } from './envelope';
import { FiltersDto } from './filters.dto';
import { SectorShareService } from './sector-share.service';

@ApiTags('indicadores')
@Controller('kpis')
export class SectorShareController {
  constructor(private readonly service: SectorShareService) {}

  @Get('sector-share')
  @ApiOperation({ summary: 'Participação por setor: unidades por Sector ÷ unidades totais (KPI 4, com aviso de setor único)' })
  @ApiOkResponse({ type: SectorShareResponse })
  get(@Query() filters: FiltersDto): Promise<SectorShareResponse> {
    return this.service.get(filters);
  }
}
