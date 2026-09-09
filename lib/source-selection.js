function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function sameNumber(left, right) {
  return left === right || Object.is(left, right);
}

function exactKeys(object, allowed) {
  return Object.keys(object).every(key => allowed.has(key));
}

function select(values, selector) {
  if (!isPlainObject(selector) || !isFiniteNumberArray(values)) return null;
  if (typeof selector.kind !== 'string') return null;

  if (selector.kind === 'positions') {
    if (!exactKeys(selector, new Set(['kind', 'start', 'end']))) return null;
    const { start, end } = selector;
    if (!Number.isInteger(start) || !Number.isInteger(end)
      || start < 0 || end > values.length || start >= end) return null;
    return Array.from({ length: end - start }, (_, offset) => start + offset);
  }

  if (selector.kind === 'value') {
    if (!exactKeys(selector, new Set(['kind', 'value'])) || !isFiniteNumber(selector.value)) return null;
    return values.reduce((indices, value, index) => {
      if (sameNumber(value, selector.value)) indices.push(index);
      return indices;
    }, []);
  }

  if (selector.kind === 'interval') {
    if (!exactKeys(selector, new Set(['kind', 'lower', 'upper', 'lower_inclusive', 'upper_inclusive']))) return null;
    const { lower, upper } = selector;
    if (!isFiniteNumber(lower) || !isFiniteNumber(upper) || lower > upper) return null;
    if (selector.lower_inclusive !== undefined && typeof selector.lower_inclusive !== 'boolean') return null;
    if (selector.upper_inclusive !== undefined && typeof selector.upper_inclusive !== 'boolean') return null;
    const lowerInclusive = selector.lower_inclusive ?? true;
    const upperInclusive = selector.upper_inclusive ?? true;
    return values.reduce((indices, value, index) => {
      const aboveLower = lowerInclusive ? value >= lower : value > lower;
      const belowUpper = upperInclusive ? value <= upper : value < upper;
      if (aboveLower && belowUpper) indices.push(index);
      return indices;
    }, []);
  }

  return null;
}

function isFiniteNumberArray(values, min = 2, max = 128) {
  return Array.isArray(values) && values.length >= min && values.length <= max
    && Array.from(values).every(isFiniteNumber);
}

function multisetDifference(actual, expected) {
  const remaining = [...expected];
  const missing = [];
  for (const value of actual) {
    const match = remaining.findIndex(candidate => sameNumber(candidate, value));
    if (match < 0) missing.push(value);
    else remaining.splice(match, 1);
  }
  return { missing, unexpected: remaining };
}

export function resolveSourceSelection(values, selector) {
  return select(values, selector);
}

/** Locate a requested subcalculation within its parent source occurrences.
 * Equal totals do not establish membership, and duplicates have finite slots. */
export function selectWithinSourceIndices(values, allowedIndices, requestedValues) {
  if (!Array.isArray(values) || !Array.isArray(allowedIndices) || !Array.isArray(requestedValues)
    || !requestedValues.length || requestedValues.some(value => !isFiniteNumber(value))
    || new Set(allowedIndices).size !== allowedIndices.length
    || allowedIndices.some(index => !Number.isInteger(index) || index < 0 || index >= values.length)) return null;
  const available = [...allowedIndices];
  const selected = [];
  for (const value of requestedValues) {
    const at = available.findIndex(index => sameNumber(values[index], value));
    if (at < 0) return null;
    selected.push(available.splice(at, 1)[0]);
  }
  return selected;
}

export function validateSourceGrouping(values, groups, coverage = 'partial') {
  const result = { ok: true, groups: [], issues: [] };
  if (!isFiniteNumberArray(values) || !Array.isArray(groups) || groups.length < 1 || groups.length > 16
    || (coverage !== 'partial' && coverage !== 'partition')) {
    result.ok = false;
    result.issues.push({ code: 'invalid_grouping' });
    return result;
  }

  const claimedIndices = new Set();
  groups.forEach((group, groupIndex) => {
    if (!isPlainObject(group) || !exactKeys(group, new Set(['selector', 'claimed_values']))) {
      result.ok = false;
      result.issues.push({ code: 'invalid_grouping', group_index: groupIndex });
      return;
    }
    const indices = select(values, group.selector);
    if (indices === null) {
      result.ok = false;
      result.issues.push({ code: 'invalid_selector', group_index: groupIndex });
      return;
    }
    if (indices.length === 0) {
      result.ok = false;
      result.issues.push({ code: 'invalid_grouping', group_index: groupIndex });
      return;
    }

    const selectedValues = indices.map(index => values[index]);
    if (group.claimed_values !== undefined) {
      if (!isFiniteNumberArray(group.claimed_values, 0, 128)) {
        result.ok = false;
        result.issues.push({ code: 'incorrect_group_membership', group_index: groupIndex });
      } else {
        const difference = multisetDifference(selectedValues, group.claimed_values);
        if (difference.missing.length || difference.unexpected.length) {
          result.ok = false;
          result.issues.push({
            code: 'incorrect_group_membership',
            group_index: groupIndex,
            missing_values: difference.missing,
            unexpected_values: difference.unexpected,
          });
        }
      }
    }

    for (const index of indices) {
      if (claimedIndices.has(index)) {
        result.ok = false;
        result.issues.push({ code: 'overlapping_groups', group_index: groupIndex });
        break;
      }
    }
    indices.forEach(index => claimedIndices.add(index));
    result.groups.push({ indices, values: selectedValues });
  });

  if (coverage === 'partition') {
    const missingIndices = values.map((_, index) => index).filter(index => !claimedIndices.has(index));
    if (missingIndices.length) {
      result.ok = false;
      result.issues.push({
        code: 'incomplete_partition',
        missing_values: missingIndices.map(index => values[index]),
      });
    }
  }
  return result;
}
