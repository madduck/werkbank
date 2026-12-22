import { describe, expect, it } from 'vitest';
import { toRows } from './deliverables';

describe('toRows', () => {
  it('marks a null step as missing and shows the rest as text', () => {
    const rows = toRows({
      steps: {
        joe_task: { result: 'Joe’s contribution' },
        alice_task: null,
        draft: { amount: 12, approved: false }
      },
      head_seq: 3
    });
    expect(rows).toEqual([
      { step: 'joe_task', present: true, fields: [['result', 'Joe’s contribution']] },
      { step: 'alice_task', present: false, fields: [] },
      {
        step: 'draft',
        present: true,
        fields: [
          ['amount', '12'],
          ['approved', 'false']
        ]
      }
    ]);
  });

  it('returns no rows when the user may see no steps', () => {
    expect(toRows({ steps: {}, head_seq: 3 })).toEqual([]);
  });
});
