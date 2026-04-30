import { KeyRound } from 'lucide-react'
import { useAppStore } from '@/store/app-store'

export function WelcomeView() {
  const workspaces = useAppStore((s) => s.workspaces)
  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="flex max-w-md flex-col items-center text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <KeyRound className="h-7 w-7" />
        </div>
        <h2 className="text-xl font-semibold">SSH Studio</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {workspaces.length === 0
            ? 'No workspaces yet. Create one from the sidebar to start managing hosts and keys.'
            : 'Pick a workspace from the sidebar to manage its hosts and keys.'}
        </p>
      </div>
    </div>
  )
}
