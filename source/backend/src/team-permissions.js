export const permissionKeys = ["studio","assistant","customers","content","products","settings","team","audit"];
export const rolePermissions = {
  owner: permissionKeys,
  admin: ["assistant","customers","content","products","settings","audit"],
  editor: ["assistant","content"],
  sales: ["customers"],
  viewer: []
};
export function effectivePermissions(role, overrides) {
  const base = Object.fromEntries(permissionKeys.map(key => [key, rolePermissions[role]?.includes(key) ?? false]));
  if (role === "owner") return base;
  if (overrides && typeof overrides === "object" && !Array.isArray(overrides)) {
    for (const key of permissionKeys) if (typeof overrides[key] === "boolean") base[key] = overrides[key];
  }
  if (typeof overrides?.studio !== "boolean") base.studio = base.assistant || base.content;
  return base;
}
export function hasPermission(role, permissions, key) {
  return role === "owner" || permissions?.[key] === true;
}

// Persist the existing Studio grant when an owner edits old records. Subsequent
// changes to publishing or assistant rights must not silently grant or revoke Studio.
export function updatePermissionOverrides(role, previous, patch, nextRole = role) {
  const next = { ...previous, ...patch };
  const before = effectivePermissions(role, previous).studio;
  if (typeof next.studio !== "boolean" && before !== effectivePermissions(nextRole, next).studio) {
    next.studio = before;
  }
  return next;
}
