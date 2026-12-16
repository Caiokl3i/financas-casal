import { InfiniteData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Achievement, AchievementsPage, api, Page, Shopping, ShoppingItem } from './api';

export const shoppingKey = ['lists', 'shopping'] as const;
export const doneKey = ['lists', 'shopping', 'done'] as const;
export const achievementsKey = ['lists', 'achievements'] as const;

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

export function useAchievements() {
  return useInfiniteQuery({
    queryKey: achievementsKey,
    queryFn: ({ pageParam }) => api<AchievementsPage>(`/achievements?offset=${pageParam}`),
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
  achievedOn?: string;
  shoppingItemId?: string;
}

type Snap = { shopping?: Shopping; done?: InfiniteData<Page<ShoppingItem>>; ach?: InfiniteData<AchievementsPage> };

/** Ações das listas, com atualização imediata na tela (e volta atrás se o servidor recusar). */
export function useListActions(onError: (msg: string) => void) {
  const qc = useQueryClient();

  const snapshot = async (): Promise<Snap> => {
    await qc.cancelQueries({ queryKey: ['lists'] });
    return {
      shopping: qc.getQueryData<Shopping>(shoppingKey),
      done: qc.getQueryData<InfiniteData<Page<ShoppingItem>>>(doneKey),
      ach: qc.getQueryData<InfiniteData<AchievementsPage>>(achievementsKey),
    };
  };
  const common = {
    onError: (e: Error, _v: unknown, snap: Snap | undefined) => {
      if (snap?.shopping) qc.setQueryData(shoppingKey, snap.shopping);
      if (snap?.done) qc.setQueryData(doneKey, snap.done);
      if (snap?.ach) qc.setQueryData(achievementsKey, snap.ach);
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

  const deleteAchievement = useMutation({
    mutationFn: (id: string) => api(`/achievements/${id}`, { method: 'DELETE' }),
    onMutate: async (id) => {
      const snap = await snapshot();
      const prev = snap.ach;
      if (prev) {
        const gone = prev.pages.flatMap((p) => p.items).find((a) => a.id === id);
        qc.setQueryData<InfiniteData<AchievementsPage>>(achievementsKey, {
          ...prev,
          pages: prev.pages.map((p) => ({
            ...p,
            items: p.items.filter((a) => a.id !== id),
            total: p.total - (gone ? 1 : 0),
            totalCents: p.totalCents - (gone?.amountCents ?? 0),
          })),
        });
      }
      return snap;
    },
    ...common,
  });

  return {
    addShopping: (v: { label: string; amountCents: number | null }) => addShopping.mutateAsync(v),
    updateShopping: (id: string, patch: ShoppingPatch) => updateShopping.mutate({ id, patch }),
    deleteShopping: (id: string) => deleteShopping.mutate(id),
    addAchievement: (v: NewAchievement) => addAchievement.mutateAsync(v),
    deleteAchievement: (id: string) => deleteAchievement.mutate(id),
  };
}

export type ListActions = ReturnType<typeof useListActions>;
