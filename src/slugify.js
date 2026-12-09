export function slugify(text) {
  if (typeof text !== 'string') {
    throw new TypeError('text must be a string');
  }

  let result = text.trim().toLowerCase();
  result = result.replace(/[ _]+/g, '-');
  result = result.replace(/[^a-z0-9-]/g, '');
  result = result.replace(/-{2,}/g, '-');
  result = result.replace(/^-|-$/g, '');

  return result;
}
