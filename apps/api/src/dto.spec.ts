import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateAllocationDto, CreateSpaceDto, UpdatePersonDto } from './dto';

const errs = async (cls: any, obj: unknown) => (await validate(plainToInstance(cls, obj))).length;
const me = { name: 'Ana', color: 'blue' };
const partner = { name: 'Bia', color: 'pink' };

describe('CreateSpaceDto', () => {
  it('casal válido', async () => expect(await errs(CreateSpaceDto, { kind: 'couple', me, partner })).toBe(0));
  it('solo válido', async () => expect(await errs(CreateSpaceDto, { kind: 'solo', me })).toBe(0));
  it('casal sem parceiro é inválido', async () => expect(await errs(CreateSpaceDto, { kind: 'couple', me })).toBeGreaterThan(0));
  it('solo com parceiro é inválido', async () =>
    expect(await errs(CreateSpaceDto, { kind: 'solo', me, partner })).toBeGreaterThan(0));
  it('nome só com espaços é inválido', async () =>
    expect(await errs(CreateSpaceDto, { kind: 'solo', me: { name: '  ', color: 'blue' } })).toBeGreaterThan(0));
  it('nome com 41 letras é inválido', async () =>
    expect(await errs(CreateSpaceDto, { kind: 'solo', me: { name: 'a'.repeat(41), color: 'blue' } })).toBeGreaterThan(0));
  it('cor fora da paleta é inválida', async () =>
    expect(await errs(CreateSpaceDto, { kind: 'solo', me: { name: 'Ana', color: 'red' } })).toBeGreaterThan(0));
});

describe('CreateAllocationDto', () => {
  it.each(['green', 'ink'])('aceita cor %s', async (color) =>
    expect(await errs(CreateAllocationDto, { label: 'X', amountCents: 1, color })).toBe(0));
  it('recusa cor fora da paleta', async () =>
    expect(await errs(CreateAllocationDto, { label: 'X', amountCents: 1, color: 'red' })).toBeGreaterThan(0));
});

describe('UpdatePersonDto', () => {
  it('aceita só nome, só cor ou nada', async () => {
    expect(await errs(UpdatePersonDto, { name: 'Ana' })).toBe(0);
    expect(await errs(UpdatePersonDto, { color: 'pink' })).toBe(0);
    expect(await errs(UpdatePersonDto, {})).toBe(0);
  });
  it('recusa nome ou cor nulos (não viram 500 no banco)', async () => {
    expect(await errs(UpdatePersonDto, { name: null })).toBeGreaterThan(0);
    expect(await errs(UpdatePersonDto, { color: null })).toBeGreaterThan(0);
  });
});
