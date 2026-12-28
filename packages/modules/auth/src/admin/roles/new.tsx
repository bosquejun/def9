import {
  AdminPage,
  ModuleLink,
  submitErrors,
  TextField,
  useModule,
  useModuleNavigate,
  usePermission,
  useTenant,
} from "@def9/admin-kit"
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@def9/ui/components/alert"
import { Button, buttonVariants } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { Icon } from "@def9/ui/components/icon"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@def9/ui/components/select"
import { SkeletonButton, SkeletonGroup } from "@def9/ui/components/skeleton"
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Copy01Icon,
} from "@hugeicons/core-free-icons"
import { useForm } from "@tanstack/react-form"
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { Suspense, useEffect, useId, useRef, useState } from "react"

import { contract, permissions } from "../../contract.ts"
import { sortRoles } from "./access.ts"
import type { Member } from "./members.tsx"
import { nameField, newRolePage } from "./new-page.ts"
import { PeopleStep, Stepper } from "./new-steps.tsx"
import { PermissionChecklist } from "./permission-checklist.tsx"
import { toggled } from "./permissions.tsx"
import { NewRoleSkeleton } from "./skeletons.tsx"

/**
 * Names a role, chooses its permissions and optionally assigns it to people. Nothing is saved until the last step's Create role, which makes the
 * role, sets its permissions, gives it to each person, then opens it.
 */
export default function NewRole() {
  return (
    <Suspense fallback={<NewRoleSkeleton />}>
      <RoleSteps />
    </Suspense>
  )
}

function RoleSteps() {
  const { api, q } = useModule(contract)
  const { id: tenant } = useTenant()
  const listsUsers = usePermission(contract, permissions.users.list)
  // An organization's members get their roles on its Members page.
  const canListUsers = listsUsers && tenant === null
  const { steps, ...page } = newRolePage(canListUsers)
  const navigate = useModuleNavigate()
  const { data: installed } = useSuspenseQuery(
    q.listPermissions.queryOptions({})
  )
  const [step, setStep] = useState(0)
  const [reached, setReached] = useState(0)
  // Each step starts at its top. The first focuses its own field.
  const stepRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (step > 0) stepRef.current?.focus()
  }, [step])
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set())
  const [people, setPeople] = useState<Member[]>([])
  // Set when the role was made but a later part of creating it failed.
  const [unfinished, setUnfinished] = useState<{ id: string; what: string }>()
  const create = useMutation(q.createRole.mutationOptions())
  const grant = useMutation(q.setRolePermissions.mutationOptions())
  const assign = useMutation(q.assignRole.mutationOptions())
  const [problem, setProblem] = useState<string>()
  const submitting = create.isPending || grant.isPending || assign.isPending
  // Only the name is a form field. Creating is done here rather than in the
  // form's submit validators, which also run whenever the name is checked.
  const form = useForm({ defaultValues: { name: "" } })

  /** Makes the role, then grants and gives it, then opens it. */
  async function submit() {
    if (!(await named())) return
    setProblem(undefined)
    let id = ""
    const failed = await submitErrors(async () => {
      id = (await create.mutateAsync({ name: form.state.values.name })).id
    })
    if (failed) {
      // Such as a name that's taken, which belongs on the first step.
      setStep(0)
      setProblem(failed.fields.name ?? failed.form)
      return
    }
    try {
      await finish(id)
      void navigate("/roles/$id", { id })
    } catch {
      // `finish` has said what's left to do.
    }
  }

  /** Grants the chosen permissions and gives the role to each person. */
  async function finish(id: string) {
    if (chosen.size) {
      await grant
        .mutateAsync({ id, permissions: [...chosen] })
        .catch((error: unknown) => {
          setUnfinished({ id, what: "setting its permissions" })
          throw error
        })
    }
    for (const person of people) {
      await assign
        .mutateAsync({ userId: person.id, roleId: id })
        .catch((error: unknown) => {
          setUnfinished({
            id,
            what: `giving it to ${person.name ?? person.email}`,
          })
          throw error
        })
    }
  }

  /** Whether the name is valid. If not, the first step opens to say why. */
  async function named() {
    const errors = await form.validateField("name", "submit")
    if (errors.length) setStep(0)
    return !errors.length
  }

  /** Opens a step. Any step past the first needs a valid name. */
  async function go(index: number) {
    if (index > 0 && !(await named())) return
    setProblem(undefined)
    setStep(index)
    setReached((current) => Math.max(current, index))
  }

  const known = new Set(
    installed
      .filter(({ grantable }) => grantable !== false)
      .map(({ name }) => name)
  )
  const last = step === steps.length - 1

  return (
    <AdminPage {...page}>
      <form.Subscribe selector={(state) => state.values.name.trim()}>
        {(name) => {
          const summaries = [
            name || "Not named yet",
            `${chosen.size} of ${installed.length} permissions`,
            people.length === 1 ? "1 person" : `${people.length} people`,
          ]
          return (
            // Like a role's tabs: the steps keep a reading width, centered.
            <div className="mx-auto grid w-full max-w-3xl gap-space-xlarge">
              <Stepper
                steps={steps.map((label, index) => ({
                  label,
                  summary: summaries[index],
                }))}
                current={step}
                reached={reached}
                onSelect={(index) => void go(index)}
              />

              {step === 0 ? (
                <form
                  noValidate
                  aria-label="Name the role"
                  className="grid max-w-md gap-space-large"
                  onSubmit={(event) => {
                    // Enter in the field moves on, like Continue.
                    event.preventDefault()
                    void go(1)
                  }}
                >
                  <form.Field
                    name="name"
                    validators={{
                      onSubmit: api.createRole.definition.input.shape.name,
                    }}
                  >
                    {(field) => (
                      <TextField
                        field={field}
                        {...nameField}
                        autoFocus
                        autoComplete="off"
                        placeholder="editor"
                      />
                    )}
                  </form.Field>
                </form>
              ) : null}

              {step === 1 ? (
                <div
                  ref={stepRef}
                  tabIndex={-1}
                  role="group"
                  aria-label="Permissions"
                  className="grid gap-space-large outline-none"
                >
                  <CopyFrom known={known} onCopy={setChosen} />
                  <PermissionChecklist
                    installed={installed}
                    chosen={chosen}
                    // Nothing is saved yet, so no row is marked as a change.
                    saved={chosen}
                    locked={(name) => !known.has(name)}
                    lockLabel={"You don\u2019t have it"}
                    onToggle={(names, on) =>
                      setChosen((current) => toggled(current, names, on))
                    }
                  />
                </div>
              ) : null}

              {step === 2 ? (
                <div
                  ref={stepRef}
                  tabIndex={-1}
                  role="group"
                  aria-label="People"
                  className="outline-none"
                >
                  <PeopleStep people={people} onChange={setPeople} />
                </div>
              ) : null}

              {unfinished ? (
                <Alert variant="warning">
                  <AlertDescription>
                    The role was created, but {unfinished.what} failed. Open it
                    to finish there.
                  </AlertDescription>
                  <AlertAction>
                    <ModuleLink
                      to="/roles/$id"
                      params={{ id: unfinished.id }}
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                      })}
                    >
                      Open role
                    </ModuleLink>
                  </AlertAction>
                </Alert>
              ) : (
                <FormMessage error={problem} />
              )}

              {/* Where things stand on the left; actions on the right, the
                  one that moves forward last, in the same place every step. */}
              <div className="flex flex-wrap items-center justify-between gap-x-space-large gap-y-space-medium border-t pt-space-large">
                <p
                  aria-live="polite"
                  className="text-sm text-pretty text-muted-foreground tabular-nums"
                >
                  {last ? (
                    <>
                      Creates{" "}
                      <span className="font-medium text-foreground">
                        {name}
                      </span>{" "}
                      {chosen.size
                        ? `with ${summaries[1]}`
                        : "with no permissions"}
                      {people.length
                        ? `, held by ${summaries[2]}.`
                        : ", held by nobody yet."}
                    </>
                  ) : (
                    `Step ${step + 1} of ${steps.length}`
                  )}
                </p>
                <div className="ml-auto flex items-center gap-space-small">
                  <ModuleLink
                    to="/roles"
                    className={buttonVariants({ variant: "ghost" })}
                  >
                    Cancel
                  </ModuleLink>
                  {step > 0 ? (
                    <Button variant="outline" onClick={() => void go(step - 1)}>
                      <Icon icon={ArrowLeft01Icon} data-icon="inline-start" />
                      Back
                    </Button>
                  ) : null}
                  {last ? (
                    <Button
                      disabled={submitting || Boolean(unfinished)}
                      onClick={() => void submit()}
                    >
                      {submitting ? "Creating…" : "Create role"}
                    </Button>
                  ) : (
                    <Button onClick={() => void go(step + 1)}>
                      Continue
                      <Icon icon={ArrowRight01Icon} data-icon="inline-end" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )
        }}
      </form.Subscribe>
    </AdminPage>
  )
}

type CopyProps = {
  known: ReadonlySet<string>
  onCopy: (permissions: ReadonlySet<string>) => void
}

/**
 * Fills the checklist with what another role grants from installed modules,
 * replacing what's checked. It's a one-time copy: later changes to either
 * role don't reach the other.
 */
function CopyFrom(props: CopyProps) {
  const id = useId()
  return (
    <Alert variant="info">
      <Icon icon={Copy01Icon} />
      <div className="col-start-2 flex flex-wrap items-center justify-between gap-x-space-large gap-y-space-small">
        <div className="grid min-w-0 gap-space-xsmall">
          <AlertTitle id={id}>Start from what another role grants</AlertTitle>
          <AlertDescription>
            Replaces what's checked now. It's a one-time copy, so later changes
            to either role stay apart.
          </AlertDescription>
        </div>
        <Suspense
          fallback={
            <SkeletonGroup label="Loading roles…">
              <SkeletonButton className="w-44" />
            </SkeletonGroup>
          }
        >
          <RoleToCopy {...props} labelledBy={id} />
        </Suspense>
      </div>
    </Alert>
  )
}

function RoleToCopy({
  known,
  onCopy,
  labelledBy,
}: CopyProps & { labelledBy: string }) {
  const { q } = useModule(contract)
  const client = useQueryClient()
  const { data: roles } = useSuspenseQuery(
    q.roles.list.queryOptions({ limit: 100 })
  )
  const options = sortRoles(roles.data).map((role) => ({
    value: role.id,
    label: role.name,
  }))
  return (
    <Select
      items={options}
      value={null}
      onValueChange={(next) => {
        if (!next) return
        void client
          .fetchQuery(q.getRolePermissions.queryOptions({ id: String(next) }))
          .then(({ permissions }) =>
            onCopy(new Set(permissions.filter((name) => known.has(name))))
          )
          .catch(() => {})
      }}
    >
      <SelectTrigger aria-labelledby={labelledBy} className="w-44">
        <SelectValue placeholder="Copy from a role…" />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
