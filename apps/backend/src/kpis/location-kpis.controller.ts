import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { FiltersDto } from './filters.dto';
import { AislePicksService } from './aisle-picks.service';
import { LocationDetailDto } from './location-detail.dto';
import { LocationDetailService } from './location-detail.service';
import { LocationParetoService } from './location-pareto.service';
import { AislePicksResponse, LevelPicksResponse, LocationDetailResponse, LocationParetoResponse, MultiAisleWavesResponse, NeverPickedResponse, ReferenceDispersionResponse } from './location-envelope';
import { LevelPicksService } from './level-picks.service';
import { MultiAisleWavesService } from './multi-aisle-waves.service';
import { NeverPickedService } from './never-picked.service';
import { ReferenceDispersionService } from './reference-dispersion.service';

// Indicadores de localização (#11): só usam o layout; o balde fora do layout fica de fora (ADR 0005).
@ApiTags('indicadores')
@Controller('kpis')
export class LocationKpisController {
  constructor(
    private readonly dispersion: ReferenceDispersionService,
    private readonly neverPicked: NeverPickedService,
    private readonly levelPicks: LevelPicksService,
    private readonly locationPareto: LocationParetoService,
    private readonly multiAisle: MultiAisleWavesService,
    private readonly aislePicks: AislePicksService,
    private readonly detail: LocationDetailService,
  ) {}

  @Get('reference-dispersion')
  @ApiOperation({ summary: 'Dispersão por referência: localizações e corredores distintos nos picks do layout e mediana entre referências (AC37, PN2)' })
  @ApiOkResponse({ type: ReferenceDispersionResponse })
  getDispersion(@Query() filters: FiltersDto): Promise<ReferenceDispersionResponse> {
    return this.dispersion.get(filters);
  }

  @Get('never-picked')
  @ApiOperation({ summary: '% de localizações dos níveis 1–2 do layout sem nenhum pick (AC38, PN2)' })
  @ApiOkResponse({ type: NeverPickedResponse })
  getNeverPicked(@Query() filters: FiltersDto): Promise<NeverPickedResponse> {
    return this.neverPicked.get(filters);
  }

  @Get('level-picks')
  @ApiOperation({ summary: 'Picks por nível z (só layout) e % de localizações de todos os níveis 1–4 sem nenhum pick (AC-E2, PN2)' })
  @ApiOkResponse({ type: LevelPicksResponse })
  getLevelPicks(@Query() filters: FiltersDto): Promise<LevelPicksResponse> {
    return this.levelPicks.get(filters);
  }

  @Get('location-pareto')
  @ApiOperation({ summary: 'Pareto de picks por localização do layout, com % acumulada; o balde fora do layout fica excluído (AC-E3, PN2)' })
  @ApiOkResponse({ type: LocationParetoResponse })
  getLocationPareto(@Query() filters: FiltersDto): Promise<LocationParetoResponse> {
    return this.locationPareto.get(filters);
  }

  @Get('aisle-picks')
  @ApiOperation({ summary: 'Picks por corredor (só layout) e balde fora do layout com contagem e % (AC16, PN2)' })
  @ApiOkResponse({ type: AislePicksResponse })
  getAislePicks(@Query() filters: FiltersDto): Promise<AislePicksResponse> {
    return this.aislePicks.get(filters);
  }

  @Get('location-detail')
  @ApiOperation({ summary: 'Detalhe da seleção (referência e/ou corredor): referências e ondas, sem pedidos (AC16)' })
  @ApiOkResponse({ type: LocationDetailResponse })
  getDetail(@Query() filters: LocationDetailDto): Promise<LocationDetailResponse> {
    return this.detail.get(filters);
  }

  @Get('multi-aisle-waves')
  @ApiOperation({ summary: '% de ondas com mais de um corredor, por onda e só com picks do layout (AC39, PN1 e PN2)' })
  @ApiOkResponse({ type: MultiAisleWavesResponse })
  getMultiAisle(@Query() filters: FiltersDto): Promise<MultiAisleWavesResponse> {
    return this.multiAisle.get(filters);
  }
}
