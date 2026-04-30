import { ThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/sonner'
import { AppShell } from '@/components/layout/app-shell'
import { EnsureKeysDirProvider } from '@/components/dialogs/ensure-keys-dir-provider'
import { AppErrorBoundary } from '@/components/layout/error-boundary'

export function App() {
  return (
    <ThemeProvider defaultTheme="system" storageKey="ssh-studio-theme">
      <AppErrorBoundary>
        <EnsureKeysDirProvider>
          <AppShell />
        </EnsureKeysDirProvider>
      </AppErrorBoundary>
      <Toaster richColors closeButton position="bottom-right" />
    </ThemeProvider>
  )
}
