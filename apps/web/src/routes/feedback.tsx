import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@def9/ui/components/select"
import { SkeletonButton, SkeletonGroup } from "@def9/ui/components/skeleton"
import { useForm } from "@tanstack/react-form"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense, useState } from "react"

import { TextField } from "@/components/text-field.tsx"
import { api, memberships, q } from "@/lib/api.ts"
import { submitErrors } from "@/lib/submit.ts"
import { BoardSkeleton, FeedbackBoard } from "./feedback-board.tsx"

export function FeedbackPage() {
  return (
    <div className="grid gap-space-large">
      <h1 className="text-2xl font-semibold tracking-tight">Feedback</h1>
      <Suspense fallback={<BoardsSkeleton />}>
        <Boards />
      </Suspense>
    </div>
  )
}

/** The page of someone in one organization, whose board opens by itself. */
function BoardsSkeleton() {
  return (
    <SkeletonGroup label="Loading your organizations…">
      <div className="flex flex-wrap items-center gap-space-medium">
        <SkeletonButton className="flex-1" />
        <SkeletonButton className="w-34" />
      </div>
      <BoardSkeleton />
    </SkeletonGroup>
  )
}

function Boards() {
  const { data } = useSuspenseQuery(memberships)
  const [chosen, choose] = useState<string | undefined>(() =>
    data.length === 1 ? data[0]?.id : undefined
  )
  const [creating, setCreating] = useState(false)
  const selected = data.find(({ id }) => id === chosen)
  const items = data.map(({ id, name }) => ({ value: id, label: name }))
  const showForm = creating || !data.length
  return (
    <>
      {showForm ? (
        <NewOrganization
          onCreated={(id) => {
            choose(id)
            setCreating(false)
          }}
          cancel={data.length ? () => setCreating(false) : undefined}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-space-medium">
            <Select
              items={items}
              value={selected?.id ?? null}
              onValueChange={(next) => {
                if (next) choose(String(next))
              }}
            >
              <SelectTrigger aria-label="Organization" className="flex-1">
                <SelectValue placeholder="Choose an organization" />
              </SelectTrigger>
              <SelectContent>
                {items.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => setCreating(true)}>
              New organization
            </Button>
          </div>
          {selected ? (
            <Suspense
              key={selected.id}
              fallback={
                <SkeletonGroup label="Loading feedback…">
                  <BoardSkeleton />
                </SkeletonGroup>
              }
            >
              <FeedbackBoard tenant={selected.id} />
            </Suspense>
          ) : (
            <p className="text-sm text-muted-foreground">
              Choose an organization to view its feedback.
            </p>
          )}
        </>
      )}
    </>
  )
}

function NewOrganization({
  onCreated,
  cancel,
}: {
  onCreated: (id: string) => void
  cancel?: (() => void) | undefined
}) {
  const create = useMutation(
    q.organizations.createOrganization.mutationOptions()
  )
  const form = useForm({
    defaultValues: { name: "" },
    validators: {
      onSubmit: api.organizations.createOrganization.definition.input,
      onSubmitAsync: ({ value }) =>
        submitErrors(async () => {
          const created = await create.mutateAsync(value)
          onCreated(created.id)
        }),
    },
  })
  return (
    <form
      noValidate
      className="grid gap-space-medium"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <p className="text-sm text-muted-foreground">
        Create an organization to start a separate feedback board.
      </p>
      <form.Field name="name">
        {(field) => (
          <TextField
            field={field}
            label="Organization name"
            autoComplete="organization"
          />
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
        {(error) => <FormMessage error={error} />}
      </form.Subscribe>
      <div className="flex gap-space-small">
        <Button type="submit" disabled={create.isPending}>
          Create organization
        </Button>
        {cancel ? (
          <Button
            type="button"
            variant="ghost"
            disabled={create.isPending}
            onClick={cancel}
          >
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  )
}
