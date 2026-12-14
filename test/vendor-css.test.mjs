import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

test('Astro prepends vendor CSS once before the banner runtime', async () => {
  const component = readFileSync(new URL('../src/ConsentBanner.astro', import.meta.url), 'utf8');
  const script = component.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.doesNotMatch(script, /cookieconsent\.css/);
  assert.match(script, /import '\.\/vendor-css';\s*import '\.\/banner-runtime';/);

  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === 'vanilla-cookieconsent/dist/cookieconsent.css?inline') {
        return { shortCircuit: true, url: 'data:text/javascript,export default "vendor"' };
      }
      return next(specifier, context);
    },
  });
  const theme = { id: 'theme' };
  const styles = [theme];
  try {
    await import('../src/vendor-css.ts?server');
    globalThis.document = {
      createElement: (tag) => ({ tag }),
      getElementById: (id) => styles.find((style) => style.id === id),
      head: { prepend: (style) => styles.unshift(style) },
    };
    await import('../src/vendor-css.ts?first');
    await import('../src/vendor-css.ts?repeat');
    assert.deepEqual(styles, [{ tag: 'style', id: 'cc-vendor-css', textContent: 'vendor' }, theme]);
  } finally {
    delete globalThis.document;
    hooks.deregister();
  }
});
