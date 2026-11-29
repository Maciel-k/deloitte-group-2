import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches } from 'class-validator';
import { FiltersDto } from './filters.dto';

/** Filtros globais mais a seleção de corredor, própria de Localizações (não é o filtro global de corredor, E5). */
export class LocationDetailDto extends FiltersDto {
  @ApiPropertyOptional({ description: 'Corredor selecionado: uma letra A–R (glossário)', example: 'A' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-R]$/)
  aisle?: string;
}
