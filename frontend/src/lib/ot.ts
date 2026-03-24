/**
 * Client-side OT utilities.
 *
 * Mirrors the server-side Go implementation in collab-service/ot/ so that
 * the client can apply incoming operations and compute ops from text diffs.
 */

import type { WireOp, WireComponent } from '../types';

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

/**
 * Apply a WireOp to a document string.
 * Mirrors ot/apply.go — byte-indexed (correct for ASCII / single-byte UTF-8).
 */
export function applyOp(doc: string, op: WireOp): string {
  if (op.baseLen !== doc.length) {
    throw new Error(
      `ot.applyOp: doc length ${doc.length} does not match op.baseLen ${op.baseLen}`
    );
  }

  let result = '';
  let pos = 0;

  for (const comp of op.components) {
    switch (comp.type) {
      case 'retain': {
        const n = comp.n!;
        result += doc.slice(pos, pos + n);
        pos += n;
        break;
      }
      case 'insert':
        result += comp.text!;
        break;
      case 'delete':
        pos += comp.n!;
        break;
      default:
        throw new Error(`ot.applyOp: unknown component type "${(comp as WireComponent).type}"`);
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Compute op from diff
// ---------------------------------------------------------------------------

/**
 * Compute a WireOp that transforms `oldText` into `newText` by finding the
 * minimal common prefix and suffix, then expressing the middle as a
 * delete+insert pair.
 *
 * This is a simple O(n) diff sufficient for single-edit events from a textarea.
 */
export function computeOp(oldText: string, newText: string): WireOp {
  let prefixLen = 0;
  const maxPrefix = Math.min(oldText.length, newText.length);
  while (prefixLen < maxPrefix && oldText[prefixLen] === newText[prefixLen]) {
    prefixLen++;
  }

  let oldSuffix = oldText.length;
  let newSuffix = newText.length;
  while (
    oldSuffix > prefixLen &&
    newSuffix > prefixLen &&
    oldText[oldSuffix - 1] === newText[newSuffix - 1]
  ) {
    oldSuffix--;
    newSuffix--;
  }

  const deletedLen = oldSuffix - prefixLen;
  const insertedText = newText.slice(prefixLen, newSuffix);
  const suffixLen = oldText.length - oldSuffix;

  const components: WireComponent[] = [];
  if (prefixLen > 0) components.push({ type: 'retain', n: prefixLen });
  if (deletedLen > 0) components.push({ type: 'delete', n: deletedLen });
  if (insertedText.length > 0) components.push({ type: 'insert', text: insertedText });
  if (suffixLen > 0) components.push({ type: 'retain', n: suffixLen });

  return {
    baseLen: oldText.length,
    targetLen: newText.length,
    components,
  };
}

// ---------------------------------------------------------------------------
// Transform
// ---------------------------------------------------------------------------

type MutableComp = { type: 'retain'; n: number }
  | { type: 'delete'; n: number }
  | { type: 'insert'; text: string };

function compLen(c: MutableComp): number {
  if (c.type === 'retain') return c.n;
  if (c.type === 'delete') return c.n;
  return c.text.length;
}

function splitComp(c: MutableComp, n: number): MutableComp {
  if (c.type === 'retain') return { type: 'retain', n: c.n - n };
  if (c.type === 'delete') return { type: 'delete', n: c.n - n };
  return { type: 'insert', text: c.text.slice(n) };
}

/**
 * Transform two concurrent operations against each other.
 * Returns [aPrime, bPrime] such that:
 *   apply(apply(doc, a), bPrime) === apply(apply(doc, b), aPrime)
 *
 * Mirrors ot/transform.go — client op 'a' wins positional ties (insert priority).
 */
export function transformOp(a: WireOp, b: WireOp): [WireOp, WireOp] {
  const aComps: MutableComp[] = a.components.map(c => ({ ...c } as MutableComp));
  const bComps: MutableComp[] = b.components.map(c => ({ ...c } as MutableComp));

  const aPrimeComps: WireComponent[] = [];
  const bPrimeComps: WireComponent[] = [];
  let aPrimeTargetLen = 0;
  let bPrimeTargetLen = 0;

  let ai = 0;
  let bi = 0;

  while (ai < aComps.length || bi < bComps.length) {
    const aComp = aComps[ai] as MutableComp | undefined;
    const bComp = bComps[bi] as MutableComp | undefined;

    // Insert from a takes priority
    if (aComp?.type === 'insert') {
      const len = aComp.text.length;
      aPrimeComps.push({ type: 'insert', text: aComp.text });
      aPrimeTargetLen += len;
      bPrimeComps.push({ type: 'retain', n: len });
      bPrimeTargetLen += len;
      ai++;
      continue;
    }

    // Insert from b
    if (bComp?.type === 'insert') {
      const len = bComp.text.length;
      aPrimeComps.push({ type: 'retain', n: len });
      aPrimeTargetLen += len;
      bPrimeComps.push({ type: 'insert', text: bComp.text });
      bPrimeTargetLen += len;
      bi++;
      continue;
    }

    if (!aComp || !bComp) break;

    const aLen = compLen(aComp);
    const bLen = compLen(bComp);
    const minLen = Math.min(aLen, bLen);

    if (aComp.type === 'retain' && bComp.type === 'retain') {
      aPrimeComps.push({ type: 'retain', n: minLen });
      aPrimeTargetLen += minLen;
      bPrimeComps.push({ type: 'retain', n: minLen });
      bPrimeTargetLen += minLen;
    } else if (aComp.type === 'delete' && bComp.type === 'delete') {
      // Both deleted same region — nothing needed in either prime
    } else if (aComp.type === 'delete' && bComp.type === 'retain') {
      aPrimeComps.push({ type: 'delete', n: minLen });
      // bPrime: nothing (chars were deleted by a)
    } else if (aComp.type === 'retain' && bComp.type === 'delete') {
      // aPrime: nothing (chars were deleted by b)
      bPrimeComps.push({ type: 'delete', n: minLen });
    }

    // Consume minLen from each side, splitting if needed
    if (aLen === minLen) {
      ai++;
    } else {
      aComps[ai] = splitComp(aComp, minLen);
    }
    if (bLen === minLen) {
      bi++;
    } else {
      bComps[bi] = splitComp(bComp, minLen);
    }
  }

  return [
    { baseLen: b.targetLen, targetLen: aPrimeTargetLen, components: aPrimeComps },
    { baseLen: a.targetLen, targetLen: bPrimeTargetLen, components: bPrimeComps },
  ];
}

// ---------------------------------------------------------------------------
// Compose
// ---------------------------------------------------------------------------

/**
 * Compose two sequential operations into one.
 * compose(a, b) produces op c such that apply(apply(doc, a), b) === apply(doc, c)
 */
export function composeOps(a: WireOp, b: WireOp): WireOp {
  const aComps: MutableComp[] = a.components.map(c => ({ ...c } as MutableComp));
  const bComps: MutableComp[] = b.components.map(c => ({ ...c } as MutableComp));

  const resultComps: WireComponent[] = [];
  let ai = 0;
  let bi = 0;

  while (ai < aComps.length || bi < bComps.length) {
    const aComp = aComps[ai] as MutableComp | undefined;
    const bComp = bComps[bi] as MutableComp | undefined;

    // a deletes first — stays in result, doesn't consume b
    if (aComp?.type === 'delete') {
      resultComps.push({ type: 'delete', n: aComp.n });
      ai++;
      continue;
    }

    // b inserts first — stays in result, doesn't consume a
    if (bComp?.type === 'insert') {
      resultComps.push({ type: 'insert', text: bComp.text });
      bi++;
      continue;
    }

    if (!aComp || !bComp) break;

    const aLen = compLen(aComp);
    const bLen = compLen(bComp);
    const minLen = Math.min(aLen, bLen);

    if (aComp.type === 'retain' && bComp.type === 'retain') {
      resultComps.push({ type: 'retain', n: minLen });
    } else if (aComp.type === 'retain' && bComp.type === 'delete') {
      resultComps.push({ type: 'delete', n: minLen });
    } else if (aComp.type === 'insert' && bComp.type === 'retain') {
      resultComps.push({ type: 'insert', text: aComp.text.slice(0, minLen) });
    } else if (aComp.type === 'insert' && bComp.type === 'delete') {
      // a inserts, b immediately deletes — cancel out
    }

    if (aLen === minLen) ai++;
    else aComps[ai] = splitComp(aComp, minLen);

    if (bLen === minLen) bi++;
    else bComps[bi] = splitComp(bComp, minLen);
  }

  return { baseLen: a.baseLen, targetLen: b.targetLen, components: resultComps };
}
