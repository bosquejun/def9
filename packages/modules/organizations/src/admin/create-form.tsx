import {
  isError,
  submitErrors,
  TextField,
  useModule,
  useTenant,
} from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { useRef, type ReactNode } from "react"
import { z } from "zod"

import { contract, type OrganizationForOwner } from "../contract.ts"
import { slugify, slugifyTyped } from "../contract/slug.ts"
import { addressOf } from "./format.ts"
import { LogoField } from "./logo-field.tsx"
import { OwnerChoice, type Owner } from "./owner-choice.tsx"

const { input } = contract.operations.createOrganization

/** What the form holds: an address nobody has filled in is an empty text. */
const newOrganizationForm = z.object({
  name: input.shape.name,
  slug: z
    .string()
    .transform((slug) => slugify(slug) || undefined)
    .pipe(input.shape.slug),
  logo: input.shape.logo.unwrap(),
  owner: z.custom<Owner>(),
})

/**
 * Creates an organization with its name, address and logo. The person becomes
 * its owner and it opens, unless they create it for someone else. It can also
 * give the app's existing data its name and owner.
 */
export function CreateOrganizationForm({
  onCreatedForOwner,
  adopt = false,
  children,
}: {
  /** Lets the person choose who owns it. Left out, it's always them. */
  onCreatedForOwner?: (created: OrganizationForOwner) => void
  /** Adopts the existing data in place of creating an empty organization. */
  adopt?: boolean
  /** Beside the submit button, such as a way back. */
  children?: ReactNode
}) {
  const { api, q } = useModule(contract)
  const { open, home } = useTenant()
  const create = useMutation(q.createOrganization.mutationOptions())
  const adoptData = useMutation(q.adoptDefault.mutationOptions())
  const createForOwner = useMutation({
    ...q.createOrganizationForOwner.mutationOptions(),
    // The cache would otherwise keep the owner's invite for minutes.
    gcTime: 0,
  })
  // The address follows the name until someone writes their own.
  const ownAddress = useRef(false)

  const form = useForm({
    defaultValues: {
      name: "",
      slug: "",
      logo: null as string | null,
      owner: "me" as Owner,
    },
    validators: {
      onSubmit: newOrganizationForm,
      async onSubmitAsync({ value: { owner, name, slug, logo } }) {
        const organization = { name, slug: slugify(slug) || undefined, logo }
        try {
          if (owner === "me") {
            const { mutateAsync } = adopt ? adoptData : create
            open((await mutateAsync(organization)).slug)
          } else {
            onCreatedForOwner?.(await createForOwner.mutateAsync(organization))
          }
        } catch (error) {
          if (
            isError(error, api.createOrganization, "SLUG_TAKEN") ||
            isError(error, api.adoptDefault, "SLUG_TAKEN") ||
            isError(error, api.createOrganizationForOwner, "SLUG_TAKEN")
          ) {
            suggest(error.details.free)
            return { fields: { slug: error.message } }
          }
          return submitErrors(() => Promise.reject(error))
        }
      },
    },
  })

  /** Fills in an address that nobody has, to take or to change. */
  function suggest(slug: string) {
    ownAddress.current = true
    form.setFieldValue("slug", slug, {
      dontRunListeners: true,
      dontValidate: true,
    })
  }

  return (
    <form
      noValidate
      className="grid gap-space-large"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Field
        name="name"
        listeners={{
          onChange({ value }) {
            if (ownAddress.current) return
            form.setFieldValue("slug", slugify(value), {
              dontRunListeners: true,
            })
          },
        }}
      >
        {(field) => (
          <TextField
            field={field}
            label="Name"
            autoComplete="organization"
            autoFocus
          />
        )}
      </form.Field>
      <form.Field
        name="slug"
        listeners={{
          onChange({ value }) {
            ownAddress.current = value !== ""
            form.setFieldValue("slug", slugifyTyped(value), {
              dontRunListeners: true,
            })
          },
        }}
      >
        {(field) => {
          const slug = slugify(field.state.value)
          return (
            <TextField
              field={field}
              label="Web address"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              hint={
                <>
                  {/* On its own line, so the form stays put as it grows. */}
                  <span
                    className={
                      slug ? "block font-medium text-foreground" : "block"
                    }
                  >
                    {addressOf(home, slug || "your-organization")}
                  </span>
                  Members open the organization here. You can’t change it later.
                </>
              }
            />
          )
        }}
      </form.Field>
      <form.Subscribe selector={(state) => state.values.name}>
        {(name) => (
          <form.Field name="logo">
            {(field) => (
              <LogoField
                name={name}
                value={field.state.value}
                onChange={(logo) => field.handleChange(logo)}
              />
            )}
          </form.Field>
        )}
      </form.Subscribe>
      {onCreatedForOwner ? (
        <form.Field name="owner">
          {(field) => (
            <OwnerChoice
              value={field.state.value}
              onChange={(owner) => field.handleChange(owner)}
            />
          )}
        </form.Field>
      ) : null}
      <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
        {(error) => <FormMessage error={error} />}
      </form.Subscribe>
      <div className="flex flex-wrap items-center gap-space-small">
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button type="submit" disabled={submitting}>
              {adopt
                ? submitting
                  ? "Adopting…"
                  : "Adopt data"
                : submitting
                  ? "Creating…"
                  : "Create organization"}
            </Button>
          )}
        </form.Subscribe>
        {children}
      </div>
    </form>
  )
}
