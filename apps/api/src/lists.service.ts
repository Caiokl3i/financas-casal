import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { unwrap } from './supabase';
import { nextOffset, PAGE_SIZE, shoppingTotals, todaySaoPaulo } from './common/lists';
import type { CreateAchievementDto, CreateShoppingDto, UpdateAchievementDto, UpdateShoppingDto } from './dto';

export interface ShoppingItemView {
  id: string;
  label: string;
  amountCents: number | null;
  done: boolean;
  doneAt: string | null;
  position: number;
}
export interface AchievementView {
  id: string;
  title: string;
  amountCents: number | null;
  achieved: boolean;
  achievedOn: string | null;
  position: number;
  shoppingItemId: string | null;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const toShopping = (r: any): ShoppingItemView => ({
  id: r.id,
  label: r.label,
  amountCents: r.amount_cents,
  done: r.done,
  doneAt: r.done_at,
  position: r.position,
});
const toAchievement = (r: any): AchievementView => ({
  id: r.id,
  title: r.title,
  amountCents: r.amount_cents,
  achieved: r.achieved ?? true,
  achievedOn: r.achieved_on,
  position: r.position ?? 0,
  shoppingItemId: r.shopping_item_id,
});
/* eslint-enable @typescript-eslint/no-explicit-any */

@Injectable()
export class ListsService {
  // ---------- Compras ----------

  /** Itens a comprar (todos) e os totais da lista inteira. */
  async shopping(sb: SupabaseClient) {
    const [pending, all] = await Promise.all([
      sb.from('shopping_items').select('*').eq('done', false).order('position').order('created_at'),
      sb.from('shopping_items').select('done, amount_cents'),
    ]);
    const totals = shoppingTotals(
      (unwrap(all) as { done: boolean; amount_cents: number | null }[]).map((r) => ({
        done: r.done,
        amountCents: r.amount_cents,
      })),
    );
    return { pending: (unwrap(pending) as unknown[]).map(toShopping), totals };
  }

  /** Itens já comprados, mais recentes primeiro, de 10 em 10. */
  async shoppingDone(sb: SupabaseClient, offset: number) {
    const res = await sb
      .from('shopping_items')
      .select('*', { count: 'exact' })
      .eq('done', true)
      .order('done_at', { ascending: false, nullsFirst: false })
      .order('id')
      .range(offset, offset + PAGE_SIZE - 1);
    const items = (unwrap(res) as unknown[]).map(toShopping);
    const total = res.count ?? items.length;
    return { items, total, nextOffset: nextOffset(offset, items.length, total) };
  }

  async addShopping(sb: SupabaseClient, dto: CreateShoppingDto) {
    const last = unwrap(
      await sb.from('shopping_items').select('position').order('position', { ascending: false }).limit(1),
    ) as { position: number }[];
    const row = unwrap(
      await sb
        .from('shopping_items')
        .insert({ label: dto.label, amount_cents: dto.amountCents ?? null, position: last.length ? last[0].position + 1 : 0 })
        .select()
        .single(),
    );
    return toShopping(row);
  }

  async updateShopping(sb: SupabaseClient, id: string, dto: UpdateShoppingDto) {
    const patch: Record<string, unknown> = {};
    if (dto.label !== undefined) patch.label = dto.label;
    if (dto.amountCents !== undefined) patch.amount_cents = dto.amountCents;
    if (dto.done !== undefined) {
      patch.done = dto.done;
      patch.done_at = dto.done ? new Date().toISOString() : null;
    }
    if (!Object.keys(patch).length) throw new BadRequestException('Nada para alterar');
    const rows = unwrap(await sb.from('shopping_items').update(patch).eq('id', id).select()) as unknown[];
    if (!rows.length) throw new NotFoundException('Item não encontrado');
    return toShopping(rows[0]);
  }

  // ---------- Conquistas ----------

  /** Conquistas (status "done", mais recentes primeiro) ou metas (status "goal", na ordem em que entraram). */
  async achievements(sb: SupabaseClient, status: 'done' | 'goal', offset: number) {
    const achieved = status === 'done';
    let q = sb.from('achievements').select('*', { count: 'exact' }).eq('achieved', achieved);
    q = achieved
      ? q.order('achieved_on', { ascending: false }).order('created_at', { ascending: false })
      : q.order('position').order('created_at');
    const [page, all] = await Promise.all([
      q.range(offset, offset + PAGE_SIZE - 1),
      sb.from('achievements').select('amount_cents').eq('achieved', achieved),
    ]);
    const items = (unwrap(page) as unknown[]).map(toAchievement);
    const total = page.count ?? items.length;
    const totalCents = (unwrap(all) as { amount_cents: number | null }[]).reduce((s, r) => s + (r.amount_cents ?? 0), 0);
    return { items, total, totalCents, nextOffset: nextOffset(offset, items.length, total) };
  }

  async addAchievement(sb: SupabaseClient, dto: CreateAchievementDto) {
    const achieved = dto.achieved ?? true;
    const insert: Record<string, unknown> = { title: dto.title, amount_cents: dto.amountCents ?? null, achieved };
    if (achieved) {
      if (dto.achievedOn) insert.achieved_on = dto.achievedOn; // senão, o banco usa hoje (Brasília)
    } else {
      insert.achieved_on = null;
      const last = unwrap(
        await sb.from('achievements').select('position').eq('achieved', false).order('position', { ascending: false }).limit(1),
      ) as { position: number }[];
      insert.position = last.length ? last[0].position + 1 : 0;
    }
    if (dto.shoppingItemId) insert.shopping_item_id = dto.shoppingItemId;
    return toAchievement(unwrap(await sb.from('achievements').insert(insert).select().single()));
  }

  /** Editar, ou mover entre "Queremos conquistar" e "Já conquistamos". */
  async updateAchievement(sb: SupabaseClient, id: string, dto: UpdateAchievementDto) {
    const patch: Record<string, unknown> = {};
    if (dto.title !== undefined) patch.title = dto.title;
    if (dto.amountCents !== undefined) patch.amount_cents = dto.amountCents;
    if (dto.achieved !== undefined) {
      patch.achieved = dto.achieved;
      patch.achieved_on = dto.achieved ? (dto.achievedOn ?? todaySaoPaulo()) : null;
    } else if (dto.achievedOn !== undefined) {
      patch.achieved_on = dto.achievedOn;
    }
    if (!Object.keys(patch).length) throw new BadRequestException('Nada para alterar');
    const rows = unwrap(await sb.from('achievements').update(patch).eq('id', id).select()) as unknown[];
    if (!rows.length) throw new NotFoundException('Não encontrado');
    return toAchievement(rows[0]);
  }

  async deleteRow(sb: SupabaseClient, table: 'shopping_items' | 'achievements', id: string) {
    const rows = unwrap(await sb.from(table).delete().eq('id', id).select('id')) as unknown[];
    if (!rows.length) throw new NotFoundException('Não encontrado');
    return { ok: true };
  }
}
