import { describe, expect, it } from 'vitest';
import { buildData, describeFieldError, parseForm } from './schema';

const schema = {
  type: 'object',
  required: ['summary'],
  properties: {
    summary: { type: 'string', maxLength: 4096, title: 'Summary' },
    kind: { type: 'string', enum: ['a', 'b'] },
    due: { type: 'string', format: 'date' },
    amount: { type: 'number', minimum: 0 },
    approved: { type: 'boolean' }
  }
};

describe('parseForm', () => {
  it('treats a missing form as having no fields', () => {
    expect(parseForm(null)).toEqual({ ok: true, fields: [] });
  });

  it('maps each supported property to an input kind', () => {
    const parsed = parseForm(schema);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const byName = Object.fromEntries(parsed.fields.map((f) => [f.name, f]));
    expect(byName.summary).toMatchObject({ kind: 'textarea', label: 'Summary', required: true });
    expect(byName.kind).toMatchObject({ kind: 'select', options: [{ value: 'a', label: 'a' }, { value: 'b', label: 'b' }] });
    expect(byName.due.kind).toBe('date');
    expect(byName.amount).toMatchObject({ kind: 'number', numeric: true, minimum: 0 });
    expect(byName.approved.kind).toBe('checkbox');
  });

  it('refuses a string with no maxLength', () => {
    expect(parseForm({ type: 'object', properties: { x: { type: 'string' } } }).ok).toBe(false);
  });

  it('reports unsupported types rather than guessing', () => {
    const parsed = parseForm({ type: 'object', properties: { items: { type: 'array' } } });
    expect(parsed.ok).toBe(false);
  });
});

describe('buildData', () => {
  it('omits blank values and keeps a false checkbox', () => {
    const parsed = parseForm(schema);
    if (!parsed.ok) throw new Error('fixture should parse');
    const data = buildData(parsed.fields, { summary: '', kind: '', amount: '12.5', approved: false });
    expect(data).toEqual({ amount: 12.5, approved: false });
  });

  it('keeps an unparseable number as sent, so the engine can reject it', () => {
    const parsed = parseForm(schema);
    if (!parsed.ok) throw new Error('fixture should parse');
    expect(buildData(parsed.fields, { amount: 'abc' })).toEqual({ amount: 'abc', approved: false });
  });
});

describe('describeFieldError', () => {
  it('translates known codes and falls back for others', () => {
    expect(describeFieldError('required')).toBe('This field is required.');
    expect(describeFieldError('something_new')).toBe('This value is not valid.');
  });
});
