import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { BudgetService } from './budget.service';
import { Current, Ctx, forgetToken, NoSpace, Public } from './auth';
import type { PersonColor } from './common/people';
import { meView } from './common/space';
import { HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import { raise, unwrap } from './supabase';
import {
  CreateAchievementDto,
  CreateAllocationDto,
  CreateItemDto,
  CreateShoppingDto,
  CreateSpaceDto,
  UpdateAchievementDto,
  UpdateAllocationDto,
  UpdateItemDto,
  UpdatePersonDto,
  UpdateShoppingDto,
} from './dto';
import { ListsService } from './lists.service';
import { parseOffset, parseStatus } from './common/lists';

@Controller()
export class AppController {
  constructor(private readonly budget: BudgetService) {}

  @Public()
  @Get()
  root() {
    return { name: 'CaJu — API', ok: true };
  }

  @Public()
  @Get('health')
  health() {
    return { ok: true };
  }

  @NoSpace()
  @Get('me')
  async me(@Current() { sb, user }: Ctx) {
    // Lê a pessoa direto do banco: o cache do guard pode estar desatualizado após editar nome ou cor.
    const person = unwrap(
      await sb.from('people').select('id, name, color').eq('user_id', user.id).maybeSingle(),
    ) as { id: string; name: string; color: PersonColor } | null;
    const space = person ? unwrap(await sb.from('spaces').select('id, kind').maybeSingle()) as { id: string; kind: 'solo' | 'couple' } | null : null;
    // Primeiro mês do espaço = a menor starts_on das pessoas (a RLS já limita ao meu espaço).
    const first = space
      ? (unwrap(await sb.from('people').select('starts_on').order('starts_on').limit(1).maybeSingle()) as { starts_on: string } | null)
      : null;
    return meView(user, person, space && first ? { ...space, startsOn: first.starts_on } : null);
  }

  /** Monta o espaço (sozinho ou casal) de quem acabou de criar a conta. */
  @NoSpace()
  @Post('spaces')
  @HttpCode(201)
  async createSpace(@Current() { sb, token }: Ctx, @Body() dto: CreateSpaceDto) {
    const spaceId = unwrap(
      await sb.rpc('create_space', {
        p_kind: dto.kind,
        p_my_name: dto.me.name,
        p_my_color: dto.me.color,
        p_partner_name: dto.partner?.name ?? null,
        p_partner_color: dto.partner?.color ?? null,
      }),
    ) as string;
    forgetToken(token);
    return { spaceId };
  }

  @Patch('people/:id')
  async updatePerson(@Current() { sb, token }: Ctx, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePersonDto) {
    const patch: Record<string, string> = {};
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.color !== undefined) patch.color = dto.color;
    if (Object.keys(patch).length === 0) throw new HttpException('Nada para alterar', HttpStatus.BAD_REQUEST);
    const res = await sb.from('people').update(patch).eq('id', id).select('id, name, color');
    if (res.error) {
      if (res.error.code === '23505') {
        throw new HttpException(
          { statusCode: HttpStatus.CONFLICT, message: 'Essa cor já é da outra pessoa' },
          HttpStatus.CONFLICT,
        );
      }
      raise(res.error);
    }
    if (!res.data?.length) throw new NotFoundException('Pessoa não encontrada');
    forgetToken(token);
    return res.data[0];
  }

  @Get('people')
  people(@Current() { sb }: Ctx) {
    return this.budget.people(sb);
  }
}

@Controller('months')
export class MonthsController {
  constructor(private readonly budget: BudgetService) {}

  @Get(':ym')
  get(@Current() { sb }: Ctx, @Param('ym') ym: string) {
    return this.budget.month(sb, ym);
  }

  @Post(':ym/items')
  addItem(@Current() { sb }: Ctx, @Param('ym') ym: string, @Body() dto: CreateItemDto) {
    return this.budget.addMonthItem(sb, ym, dto);
  }

  @Post(':ym/allocations')
  addAllocation(@Current() { sb }: Ctx, @Param('ym') ym: string, @Body() dto: CreateAllocationDto) {
    return this.budget.addMonthAllocation(sb, ym, dto);
  }
}

@Controller('items')
export class ItemsController {
  constructor(private readonly budget: BudgetService) {}

  @Patch(':id')
  update(@Current() { sb }: Ctx, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateItemDto) {
    return this.budget.updateItem(sb, 'month_items', id, dto);
  }

  @Delete(':id')
  remove(@Current() { sb }: Ctx, @Param('id', ParseUUIDPipe) id: string) {
    return this.budget.deleteRow(sb, 'month_items', id);
  }
}

@Controller('allocations')
export class AllocationsController {
  constructor(private readonly budget: BudgetService) {}

  @Patch(':id')
  update(@Current() { sb }: Ctx, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAllocationDto) {
    return this.budget.updateAllocation(sb, 'month_allocations', id, dto);
  }

  @Delete(':id')
  remove(@Current() { sb }: Ctx, @Param('id', ParseUUIDPipe) id: string) {
    return this.budget.deleteRow(sb, 'month_allocations', id);
  }
}

@Controller('template')
export class TemplateController {
  constructor(private readonly budget: BudgetService) {}

  @Get()
  get(@Current() { sb }: Ctx) {
    return this.budget.template(sb);
  }

  @Post('items')
  addItem(@Current() { sb }: Ctx, @Body() dto: CreateItemDto) {
    return this.budget.addTemplateItem(sb, dto);
  }

  @Patch('items/:id')
  updateItem(@Current() { sb }: Ctx, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateItemDto) {
    return this.budget.updateItem(sb, 'template_items', id, dto);
  }

  @Delete('items/:id')
  removeItem(@Current() { sb }: Ctx, @Param('id', ParseUUIDPipe) id: string) {
    return this.budget.deleteRow(sb, 'template_items', id);
  }

  @Post('allocations')
  addAllocation(@Current() { sb }: Ctx, @Body() dto: CreateAllocationDto) {
    return this.budget.addTemplateAllocation(sb, dto);
  }

  @Patch('allocations/:id')
  updateAllocation(
    @Current() { sb }: Ctx,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAllocationDto,
  ) {
    return this.budget.updateAllocation(sb, 'template_allocations', id, dto);
  }

  @Delete('allocations/:id')
  removeAllocation(@Current() { sb }: Ctx, @Param('id', ParseUUIDPipe) id: string) {
    return this.budget.deleteRow(sb, 'template_allocations', id);
  }
}

@Controller('shopping')
export class ShoppingController {
  constructor(private readonly lists: ListsService) {}

  @Get()
  get(@Current() { sb }: Ctx) {
    return this.lists.shopping(sb);
  }

  @Get('done')
  done(@Current() { sb }: Ctx, @Query('offset') offset?: string) {
    return this.lists.shoppingDone(sb, parseOffset(offset));
  }

  @Post()
  add(@Current() { sb }: Ctx, @Body() dto: CreateShoppingDto) {
    return this.lists.addShopping(sb, dto);
  }

  @Patch(':id')
  update(@Current() { sb }: Ctx, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateShoppingDto) {
    return this.lists.updateShopping(sb, id, dto);
  }

  @Delete(':id')
  remove(@Current() { sb }: Ctx, @Param('id', ParseUUIDPipe) id: string) {
    return this.lists.deleteRow(sb, 'shopping_items', id);
  }
}

@Controller('achievements')
export class AchievementsController {
  constructor(private readonly lists: ListsService) {}

  @Get()
  get(@Current() { sb }: Ctx, @Query('status') status?: string, @Query('offset') offset?: string) {
    return this.lists.achievements(sb, parseStatus(status), parseOffset(offset));
  }

  @Post()
  add(@Current() { sb }: Ctx, @Body() dto: CreateAchievementDto) {
    return this.lists.addAchievement(sb, dto);
  }

  @Patch(':id')
  update(@Current() { sb }: Ctx, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAchievementDto) {
    return this.lists.updateAchievement(sb, id, dto);
  }

  @Delete(':id')
  remove(@Current() { sb }: Ctx, @Param('id', ParseUUIDPipe) id: string) {
    return this.lists.deleteRow(sb, 'achievements', id);
  }
}
