import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MultiSectorOrdersResponse } from './envelope';
import { FiltersDto } from './filters.dto';
import { MultiSectorOrdersService } from './multi-sector-orders.service';

@ApiTags('indicadores')
@Controller('kpis')
export class MultiSectorOrdersController {
  constructor(private readonly service: MultiSectorOrdersService) {}

  @Get('multi-sector-orders')
  @ApiOperation({ summary: 'Pedidos multissetor: % de pedidos com mais de um Sector (KPI 5, com aviso de setor único)' })
  @ApiOkResponse({ type: MultiSectorOrdersResponse })
  get(@Query() filters: FiltersDto): Promise<MultiSectorOrdersResponse> {
    return this.service.get(filters);
  }
}
