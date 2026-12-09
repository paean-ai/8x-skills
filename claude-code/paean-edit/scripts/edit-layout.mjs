// Workspace artifact records are returned in descending creation order.
// Keep the latest Clide deployment for this handle, including a custom entry.
export function findEditArtifact(items, handle) {
  if (!Array.isArray(items) || !handle) return null
  return items.find(item => item?.kind === 'published-site' &&
    item.refHashKey === handle && item.metadata?.target === 'clide') ?? null
}

export function normalizeEditLayout(layout) {
  if (typeof layout?.pathPrefix !== 'string' || typeof layout.indexFile !== 'string') return null
  const pathPrefix = layout.pathPrefix.replace(/\/+$/, '')
  const indexFile = layout.indexFile
  if (!indexFile || (layout.pathPrefix && !pathPrefix)) return null
  for (const value of [pathPrefix, indexFile].filter(Boolean)) {
    if (/[\\:\x00-\x1f]/u.test(value) || value.split('/').some(part => !part || part === '.' || part === '..')) return null
  }
  return { pathPrefix, indexFile }
}
