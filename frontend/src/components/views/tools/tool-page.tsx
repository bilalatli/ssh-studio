interface Props {
  title: string
  icon: React.ReactNode
  description?: string
  children: React.ReactNode
}

export function ToolPage({ title, icon, description, children }: Props) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b px-6">
        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
          {icon}
        </span>
        <div className="flex min-w-0 flex-col leading-tight">
          <h1 className="text-base font-semibold">{title}</h1>
          {description && (
            <p className="truncate text-[11px] text-muted-foreground">{description}</p>
          )}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-auto p-6">
        <div className="mx-auto flex max-w-4xl flex-col gap-4">{children}</div>
      </div>
    </div>
  )
}
