/** The fields of every form that asks for an account. */
export function credentials(password: "current-password" | "new-password") {
  return [
    {
      name: "email",
      label: "Email",
      type: "email" as const,
      autoComplete: "email",
    },
    {
      name: "password",
      label: "Password",
      type: "password" as const,
      autoComplete: password,
    },
  ]
}
