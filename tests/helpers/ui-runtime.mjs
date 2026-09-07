import { registerHooks } from 'node:module';

// Use the same real framework shims as Vinext's Vite build when rendering
// client components in Node. No UI components, hooks or translation data are mocked.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'next/link' || specifier === 'next/navigation')
      return nextResolve(specifier.replace('next/', 'vinext/shims/'), context);
    return nextResolve(specifier, context);
  },
});
