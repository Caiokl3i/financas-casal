import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PersonColor } from './common/people';
import { anonClient, userClient } from './supabase';

export interface Person {
  id: string;
  name: string;
  color: PersonColor;
}

export interface AuthUser {
  id: string;
  email: string | null;
}

export interface Ctx {
  person: Person | null;
  user: AuthUser;
  token: string;
  sb: SupabaseClient;
}

const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

const NO_SPACE = 'noSpace';
/** Libera a rota para quem está logado mas ainda não montou o espaço. */
export const NoSpace = () => SetMetadata(NO_SPACE, true);

/** Injeta `{ person, sb }` do usuário logado no controller. */
export const Current = createParamDecorator((_: unknown, ctx: ExecutionContext): Ctx => {
  const req = ctx.switchToHttp().getRequest();
  return { person: req.person, user: req.user, token: req.token, sb: req.sb };
});

// Cache curto para não validar o mesmo token no Supabase a cada requisição.
// Só guarda resultado com pessoa: quem ainda não tem espaço é consultado de novo.
const cache = new Map<string, { person: Person; user: AuthUser; exp: number }>();
const TTL_MS = 60_000;

/** Esquece o token no cache (ex.: depois de montar o espaço). */
export function forgetToken(token: string): void {
  cache.delete(token);
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers?.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
    if (!token) throw new UnauthorizedException('Faça login');

    const sb = userClient(token);
    const hit = cache.get(token);
    if (hit && hit.exp > Date.now()) {
      req.person = hit.person;
      req.user = hit.user;
      req.token = token;
      req.sb = sb;
      return true;
    }

    const { data, error } = await anonClient().auth.getUser(token);
    if (error || !data.user) throw new UnauthorizedException('Sessão expirada, entre de novo');

    const user: AuthUser = { id: data.user.id, email: data.user.email ?? null };

    const { data: person } = await sb
      .from('people')
      .select('id, name, color')
      .eq('user_id', user.id)
      .maybeSingle();
    req.user = user;
    req.token = token;
    req.sb = sb;
    if (!person) {
      const noSpace = this.reflector.getAllAndOverride<boolean>(NO_SPACE, [ctx.getHandler(), ctx.getClass()]);
      if (!noSpace) throw new ForbiddenException('Monte seu espaço primeiro');
      req.person = null;
      return true;
    }

    if (cache.size > 100) cache.clear();
    cache.set(token, { person: person as Person, user, exp: Date.now() + TTL_MS });
    req.person = person;
    return true;
  }
}
