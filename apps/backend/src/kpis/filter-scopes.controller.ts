import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { FilterScopesResponse } from './filter-scopes.dto';
import { FilterScopesService } from './filter-scopes.service';
import { FiltersDto } from './filters.dto';

@ApiTags('filtros')
@Controller('filters')
export class FilterScopesController {
  constructor(private readonly service: FilterScopesService) {}

  @Get('scopes')
  @ApiOperation({ summary: 'Efeito dos filtros nas três semânticas: linhas, pedidos que contêm, ondas que contêm' })
  @ApiOkResponse({ type: FilterScopesResponse })
  get(@Query() filters: FiltersDto): Promise<FilterScopesResponse> {
    return this.service.get(filters);
  }
}
