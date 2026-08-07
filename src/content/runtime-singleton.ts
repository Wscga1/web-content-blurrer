const RUNTIME_KEY = '__webContentBlurrerRuntimeV1__';

export function claimContentRuntime(scope: Record<string, unknown>, start: () => void): boolean {
  if (scope[RUNTIME_KEY]) return false;
  scope[RUNTIME_KEY] = true;
  start();
  return true;
}
