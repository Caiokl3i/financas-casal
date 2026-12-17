import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  Validate,
} from 'class-validator';
import { DEST_COLORS, DestColor, PERSON_COLORS, PersonColor } from './common/people';

const MAX_CENTS = 100_000_000; // R$ 1 milhão
const trimOrNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? (value.trim() === '' ? null : value.trim()) : value;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class PersonInputDto {
  @IsString()
  @MinLength(1, { message: 'Nome precisa ter de 1 a 40 letras' })
  @MaxLength(40, { message: 'Nome precisa ter de 1 a 40 letras' })
  @Transform(trim)
  name: string;

  @IsIn(PERSON_COLORS, { message: 'Escolha uma cor' })
  color: PersonColor;
}

/** Espaço sozinho vira casal: a nova pessoa aparece a partir de `startsOn` ("AAAA-MM"). */
export class AddPersonDto extends PersonInputDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Escolha o mês' })
  startsOn: string;
}

export class CreateInviteDto {
  @IsUUID('all', { message: 'Pessoa inválida' })
  personId: string;
}

export class AcceptInviteDto extends PersonInputDto {
  @IsString()
  @Matches(/^[0-9a-f]{64}$/, { message: 'Esse convite não vale mais. Peça um link novo.' })
  token: string;
}

@ValidatorConstraint({ name: 'soloSemParceiro', async: false })
class SoloSemParceiro implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments) {
    return (args.object as CreateSpaceDto).kind !== 'solo' || value === undefined || value === null;
  }
  defaultMessage() {
    return 'Espaço só seu não tem outra pessoa';
  }
}

export class CreateSpaceDto {
  @IsIn(['solo', 'couple'])
  kind: 'solo' | 'couple';

  @ValidateNested()
  @Type(() => PersonInputDto)
  @IsDefined()
  me: PersonInputDto;

  @Validate(SoloSemParceiro)
  @ValidateIf((o: CreateSpaceDto) => o.kind === 'couple' || (o.partner !== undefined && o.partner !== null))
  @IsDefined({ message: 'Dados do casal incompletos' })
  @ValidateNested()
  @Type(() => PersonInputDto)
  partner?: PersonInputDto;
}

export class UpdatePersonDto {
  // ValidateIf (e não IsOptional): IsOptional também pula o null, que cairia no banco como 500.
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  @MinLength(1, { message: 'Nome precisa ter de 1 a 40 letras' })
  @MaxLength(40, { message: 'Nome precisa ter de 1 a 40 letras' })
  @Transform(trim)
  name?: string;

  @ValidateIf((_, v) => v !== undefined)
  @IsIn(PERSON_COLORS, { message: 'Escolha uma cor' })
  color?: PersonColor;
}

export class CreateItemDto {
  @IsUUID()
  personId: string;

  @IsIn(['income', 'expense'])
  kind: 'income' | 'expense';

  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Transform(trimOrNull)
  description?: string | null;

  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  amountCents: number;

  @IsOptional()
  @IsBoolean()
  repeat?: boolean;
}

export class UpdateItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Transform(trimOrNull)
  description?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  amountCents?: number;

  @IsOptional()
  @IsBoolean()
  paid?: boolean;
}

export class CreateAllocationDto {
  @IsString()
  @MinLength(1, { message: 'Dê um nome ao destino' })
  @MaxLength(60)
  @Transform(trim)
  label: string;

  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  amountCents: number;

  @IsIn(DEST_COLORS)
  color: DestColor;
}

export class UpdateAllocationDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'Dê um nome ao destino' })
  @MaxLength(60)
  @Transform(trim)
  label?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  amountCents?: number;

  @IsOptional()
  @IsIn(DEST_COLORS)
  color?: DestColor;
}

export class CreateShoppingDto {
  @IsString()
  @MinLength(1, { message: 'Diga o que querem comprar' })
  @MaxLength(80)
  @Transform(trim)
  label: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  amountCents?: number | null;
}

export class UpdateShoppingDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'Diga o que querem comprar' })
  @MaxLength(80)
  @Transform(trim)
  label?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  amountCents?: number | null;

  @IsOptional()
  @IsBoolean()
  done?: boolean;
}

export class CreateAchievementDto {
  @IsString()
  @MinLength(1, { message: 'Diga o que vocês conquistaram' })
  @MaxLength(80)
  @Transform(trim)
  title: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  amountCents?: number | null;

  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'Data inválida' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Data inválida' })
  achievedOn?: string;

  @IsOptional()
  @IsUUID()
  shoppingItemId?: string;

  /** false = meta ("Queremos conquistar"). */
  @IsOptional()
  @IsBoolean()
  achieved?: boolean;
}

export class UpdateAchievementDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'Diga o que vocês conquistaram' })
  @MaxLength(80)
  @Transform(trim)
  title?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  amountCents?: number | null;

  @IsOptional()
  @IsBoolean()
  achieved?: boolean;

  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'Data inválida' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Data inválida' })
  achievedOn?: string;
}
