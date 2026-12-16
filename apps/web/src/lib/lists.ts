import { InfiniteData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Achievement, AchievementsPage, api, Page, Shopping, ShoppingItem } from './api';

export const shoppingKey = ['lists', 'shopping'] as const;
export const doneKey = ['lists', 'shopping', 'done'] as const;
export type AchStatus = 'done' | 'goal';
export const achievementsKey = (status: AchStatus) => ['lists', 'achievements', status] as const;

const live = { refetchOnWindowFocus: true, refetchInterval: 30_000 } as const;

export function useShopping() {
  return useQuery({ queryKey: shoppingKey, queryFn: () => api<Shopping>('/shopping'), ...live });
}

export function useShoppingDone() {
  return useInfiniteQuery({
    queryKey: doneKey,
    queryFn: ({ pageParam }) => api<Page<ShoppingItem>>(`/shopping/done?offset=${pageParam}`),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset ?? undefined,
    ...live,
  });
}

/** "done" = já conquistamos; "goal" = queremos conquistar (metas). */
export function useAchievements(status: AchStatus) {
  return useInfiniteQuery({
    queryKey: achievementsKey(status),
    queryFn: ({ pageParam }) => api<AchievementsPage>(`/achievements?status=${status}&offset=${pageParam}`),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset ?? undefined,
    ...live,
  });
}

/** Data de hoje (AAAA-MM-DD) no horário de Brasília. */
export function todayIso(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
}

/** "2026-12-16" → "16/12/2026". */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export interface ShoppingPatch {
  label?: string;
  amountCents?: number | null;
  done?: boolean;
}
export interface NewAchievement {
  title: string;
  amountCents: number | null;
  achieved?: boolean;
  achievedOn?: string;
  shoppingItemId?: string;
}
export interface AchievementPatch {
  title?: string;
  amountCents?: number | null;
  achieved?: boolean;
  achievedOn?: string;
}

type AchData = InfiniteData<AchievementsPage>;
type Snap = { shopping?: Shopping; done?: InfiniteData<Page<ShoppingItem>>; ach?: AchData; goal?: AchData };

/** Ações das listas, com atualização imediata na tela (e volta atrás se o servidor recusar). */
export function useListActions(onError: (msg: string) => void) {
  const qc = useQueryClient();

  const snapshot = async (): Promise<Snap> => {
    await qc.cancelQueries({ queryKey: ['lists'] });
    return {
      shopping: qc.getQueryData<Shopping>(shoppingKey),
      done: qc.getQueryData<InfiniteData<Page<ShoppingItem>>>(doneKey),
      ach: qc.getQueryData<AchData>(achievementsKey('done')),
      goal: qc.getQueryData<AchData>(achievementsKey('goal')),
    };
  };
  const common = {
    onError: (e: Error, _v: unknown, snap: Snap | undefined) => {
      if (snap?.shopping) qc.setQueryData(shoppingKey, snap.shopping);
      if (snap?.done) qc.setQueryData(doneKey, snap.done);
      if (snap?.ach) qc.setQueryData(achievementsKey('done'), snap.ach);
      if (snap?.goal) qc.setQueryData(achievementsKey('goal'), snap.goal);
      onError(e.message);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['lists'] }),
  };

  const setShopping = (fn: (s: Shopping) => Shopping) => {
    const prev = qc.getQueryData<Shopping>(shoppingKey);
    if (prev) qc.setQueryData<Shopping>(shoppingKey, fn(prev));
  };
  /** Aplica fn aos itens de cada página carregada; `prepend` entra no topo da primeira página. */
  const setDone = (fn: (items: ShoppingItem[]) => ShoppingItem[], totalDelta = 0, prepend?: ShoppingItem) => {
    const prev = qc.getQueryData<InfiniteData<Page<ShoppingItem>>>(doneKey);
    if (!prev) return;
    qc.setQueryData<InfiniteData<Page<ShoppingItem>>>(doneKey, {
      ...prev,
      pages: prev.pages.map((p, i) => ({
        ...p,
        items: i === 0 && prepend ? [prepend, ...fn(p.items)] : fn(p.items),
        total: p.total + totalDelta,
      })),
    });
  };
  const findItem = (id: string): ShoppingItem | undefined =>
    qc.getQueryData<Shopping>(shoppingKey)?.pending.find((i) => i.id === id) ??
    qc.getQueryData<InfiniteData<Page<ShoppingItem>>>(doneKey)?.pages.flatMap((p) => p.items).find((i) => i.id === id);

  const addShopping = useMutation({
    mutationFn: (v: { label: string; amountCents: number | null }) =>
      api<ShoppingItem>('/shopping', { method: 'POST', body: v }),
    ...common,
  });

  const updateShopping = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ShoppingPatch }) =>
      api<ShoppingItem>(`/shopping/${id}`, { method: 'PATCH', body: patch }),
    onMutate: async ({ id, patch }) => {
      const snap = await snapshot();
      const item = findItem(id);
      if (!item) return snap;
      const next: ShoppingItem = { ...item, ...patch, doneAt: patch.done ? new Date().toISOString() : patch.done === false ? null : item.doneAt };
      const v = (x: ShoppingItem) => x.amountCents ?? 0;
      if (patch.done === true && !item.done) {
        setShopping((s) => ({
          pending: s.pending.filter((i) => i.id !== id),
          totals: { ...s.totals, pendente: s.totals.pendente - v(item), comprado: s.totals.comprado + v(next), compradosCount: s.totals.compradosCount + 1 },
        }));
        setDone((items) => items.filter((i) => i.id !== id), 1, next);
      } else if (patch.done === false && item.done) {
        setDone((items) => items.filter((i) => i.id !== id), -1);
        setShopping((s) => ({
          pending: [...s.pending, next].sort((a, b) => a.position - b.position),
          totals: { ...s.totals, pendente: s.totals.pendente + v(next), comprado: s.totals.comprado - v(item), compradosCount: s.totals.compradosCount - 1 },
        }));
      } else if (!item.done) {
        setShopping((s) => ({
          pending: s.pending.map((i) => (i.id === id ? next : i)),
          totals: { ...s.totals, pendente: s.totals.pendente - v(item) + v(next) },
        }));
      } else {
        setDone((items) => items.map((i) => (i.id === id ? next : i)));
      }
      return snap;
    },
    ...common,
  });

  const deleteShopping = useMutation({
    mutationFn: (id: string) => api(`/shopping/${id}`, { method: 'DELETE' }),
    onMutate: async (id) => {
      const snap = await snapshot();
      const item = findItem(id);
      if (item && !item.done) {
        setShopping((s) => ({
          pending: s.pending.filter((i) => i.id !== id),
          totals: { ...s.totals, pendente: s.totals.pendente - (item.amountCents ?? 0) },
        }));
      } else if (item) {
        setDone((items) => items.filter((i) => i.id !== id), -1);
      }
      return snap;
    },
    ...common,
  });

  const addAchievement = useMutation({
    mutationFn: (v: NewAchievement) => api<Achievement>('/achievements', { method: 'POST', body: v }),
    ...common,
  });

  /** Muda os itens de uma lista de conquistas já carregada; `add` entra no topo e ajusta total e soma. */
  const editAch = (status: AchStatus, fn: (items: Achievement[]) => Achievement[], add?: Achievement) => {
    const key = achievementsKey(status);
    const prev = qc.getQueryData<AchData>(key);
    if (!prev) return;
    const before = prev.pages.flatMap((p) => p.items);
    const pages = prev.pages.map((p, i) => ({ ...p, items: i === 0 && add ? [add, ...fn(p.items)] : fn(p.items) }));
    const after = pages.flatMap((p) => p.items);
    const sum = (xs: Achievement[]) => xs.reduce((t, a) => t + (a.amountCents ?? 0), 0);
    const dCount = after.length - before.length;
    const dCents = sum(after) - sum(before);
    qc.setQueryData<AchData>(key, { ...prev, pages: pages.map((p) => ({ ...p, total: p.total + dCount, totalCents: p.totalCents + dCents })) });
  };
  const findAch = (id: string): Achievement | undefined =>
    (['goal', 'done'] as const)
      .flatMap((st) => qc.getQueryData<AchData>(achievementsKey(st))?.pages.flatMap((p) => p.items) ?? [])
      .find((a) => a.id === id);

  const updateAchievement = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: AchievementPatch }) =>
      api<Achievement>(`/achievements/${id}`, { method: 'PATCH', body: patch }),
    onMutate: async ({ id, patch }) => {
      const snap = await snapshot();
      const item = findAch(id);
      if (!item) return snap;
      const from: AchStatus = item.achieved ? 'done' : 'goal';
      const achieved = patch.achieved ?? item.achieved;
      const next: Achievement = {
        ...item,
        ...patch,
        achieved,
        achievedOn: achieved ? (patch.achievedOn ?? item.achievedOn ?? todayIso()) : null,
      };
      const to: AchStatus = achieved ? 'done' : 'goal';
      if (from === to) {
        editAch(from, (xs) => xs.map((a) => (a.id === id ? next : a)));
      } else {
        editAch(from, (xs) => xs.filter((a) => a.id !== id));
        editAch(to, (xs) => xs, next);
      }
      return snap;
    },
    ...common,
  });

  const deleteAchievement = useMutation({
    mutationFn: (id: string) => api(`/achievements/${id}`, { method: 'DELETE' }),
    onMutate: async (id) => {
      const snap = await snapshot();
      const item = findAch(id);
      if (item) editAch(item.achieved ? 'done' : 'goal', (xs) => xs.filter((a) => a.id !== id));
      return snap;
    },
    ...common,
  });

  return {
    addShopping: (v: { label: string; amountCents: number | null }) => addShopping.mutateAsync(v),
    updateShopping: (id: string, patch: ShoppingPatch) => updateShopping.mutate({ id, patch }),
    deleteShopping: (id: string) => deleteShopping.mutate(id),
    addAchievement: (v: NewAchievement) => addAchievement.mutateAsync(v),
    updateAchievement: (id: string, patch: AchievementPatch) => updateAchievement.mutate({ id, patch }),
    deleteAchievement: (id: string) => deleteAchievement.mutate(id),
  };
}

export type ListActions = ReturnType<typeof useListActions>;
