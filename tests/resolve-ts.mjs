// Node roda .ts direto (--experimental-strip-types), mas não resolve import sem extensão
// como o Vite faz. Este gancho tenta "<caminho>.ts" quando o import relativo não tem extensão.
import { register } from 'node:module';

register(
  'data:text/javascript,' +
    encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if ((spec.startsWith('./') || spec.startsWith('../')) && !/\\.[cm]?[jt]sx?$/.test(spec)) {
    try {
      return await next(spec + '.ts', ctx);
    } catch {}
  }
  return next(spec, ctx);
}`),
);
