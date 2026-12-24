/** What the new role page says before its data is there. */
export function newRolePage(canListUsers: boolean) {
  return {
    back: { to: "/roles", label: "Roles" },
    title: "New role",
    description: canListUsers
      ? "Name the role, choose what it grants and who gets it. Nothing is saved until you create it."
      : "Name the role and choose its permissions.",
    steps: canListUsers
      ? ["Name", "Permissions", "People"]
      : ["Name", "Permissions"],
  }
}

export const nameField = {
  label: "Name",
  hint: "Name it for what it lets people do. You can rename it later.",
}
