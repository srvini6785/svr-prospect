import { describe, it, expect } from 'vitest';
import { validateGraph } from '../modules/workflows/index';

describe('validateGraph', () => {
  it('accepts dag', () => {
    const r = validateGraph({ nodes: [{id:'a',kind:'trigger',config:{}},{id:'b',kind:'action',config:{}}], edges:[{from:'a',to:'b'}] });
    expect(r.ok).toBe(true);
  });
  it('rejects cycle', () => {
    const r = validateGraph({ nodes: [{id:'a',kind:'trigger',config:{}},{id:'b',kind:'action',config:{}}], edges:[{from:'a',to:'b'},{from:'b',to:'a'}] });
    expect(r.ok).toBe(false);
  });
});
