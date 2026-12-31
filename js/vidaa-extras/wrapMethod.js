// Replaces target[name] with wrapper(original). Throws when upstream renamed the method,
// so the fork's tests notice it before a release.
export function wrapMethod(target, name, wrapper) {
  const original = target?.[name];
  if (typeof original !== "function") throw new Error(`VIDAA extras: ${name} is missing`);
  target[name] = wrapper(original);
}
