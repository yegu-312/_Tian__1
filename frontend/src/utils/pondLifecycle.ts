const labels: Record<string, string> = {
  draft: '审核中',
  active: '在养',
  dispose_pending: '弃置审核中',
  closed: '已弃置',
  rejected: '已驳回',
}

export function pondLifecycleLabel(value: string | null | undefined): string {
  if (!value) return '—'
  return labels[value] ?? value
}
