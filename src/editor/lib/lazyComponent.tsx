import { lazy, Suspense, type ComponentType } from 'react'

/** Loads a component only when it renders, showing nothing in the meantime. */
export function lazyComponent<P extends object>(load: () => Promise<{ default: ComponentType<P> }>): ComponentType<P> {
  const C = lazy(load) as unknown as ComponentType<P>
  return function LazyComponent(props: P) {
    return (
      <Suspense fallback={null}>
        <C {...props} />
      </Suspense>
    )
  }
}
