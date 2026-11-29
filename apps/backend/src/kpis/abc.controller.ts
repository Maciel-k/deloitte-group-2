import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AbcResponse } from './envelope';
import { AbcService } from './abc.service';
import { FiltersDto } from './filters.dto';

@ApiTags('indicadores')
@Controller('kpis')
export class AbcController {
  constructor(private readonly service: AbcService) {}

  @Get('abc')
  @ApiOperation({ summary: 'ABC calculada: curva por referência, classes fixas e coincidência com a ABCCOD (KPI 1)' })
  @ApiOkResponse({ type: AbcResponse })
  get(@Query() filters: FiltersDto): Promise<AbcResponse> {
    return this.service.get(filters);
  }
}
