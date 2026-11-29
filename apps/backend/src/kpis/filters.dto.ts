import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional, IsString, Matches } from 'class-validator';

/** Parâmetros dos filtros, iguais em todos os endpoints (ADR 0007). Tudo validado (ADR 0010). */
export class FiltersDto {
  @ApiPropertyOptional({ description: 'Início do período (data de criação do pedido), AAAA-MM-DD, inclusivo', example: '2023-02-01' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  from?: string;

  @ApiPropertyOptional({ description: 'Fim do período (data de criação do pedido), AAAA-MM-DD, inclusivo', example: '2023-02-28' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  to?: string;

  @ApiPropertyOptional({ description: 'Referência de produto', example: 'P001' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9._-]{1,40}$/)
  product?: string;

  @ApiPropertyOptional({ description: 'Classe ABC calculada (fixa para o período completo)', enum: ['A', 'B', 'C'] })
  @IsOptional()
  @IsIn(['A', 'B', 'C'])
  abcClass?: 'A' | 'B' | 'C';
}
