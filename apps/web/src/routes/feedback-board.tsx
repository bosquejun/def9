import { Button } from "@def9/ui/components/button"
import { EmptyState } from "@def9/ui/components/empty-state"
import { FormMessage } from "@def9/ui/components/form-message"
import {
  SkeletonButton,
  SkeletonField,
  SkeletonText,
} from "@def9/ui/components/skeleton"
import { useForm } from "@tanstack/react-form"
import { useMutation, useSuspenseInfiniteQuery } from "@tanstack/react-query"

import { TextField } from "@/components/text-field.tsx"
import { board } from "@/lib/api.ts"
import { submitErrors } from "@/lib/submit.ts"

type Board = ReturnType<typeof board>

const question = "What should we improve?"

export function BoardSkeleton() {
  return (
    <div className="grid gap-space-xlarge">
      <div className="grid gap-space-medium">
        <SkeletonField label={question} />
        <SkeletonButton className="w-26" />
      </div>
      <ul className="divide-y border-y">
        {["w-56", "w-40", "w-64", "w-48", "w-52"].map((width) => (
          <li
            key={width}
            className="flex items-baseline gap-space-medium py-space-medium"
          >
            <div className="grid min-w-0 flex-1 gap-space-xsmall">
              <span className="text-sm">
                <SkeletonText className={width} />
              </span>
              <span className="text-xs">
                <SkeletonText className="w-20" />
              </span>
            </div>
            <span className="text-sm">
              <SkeletonText className="w-12" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function FeedbackBoard({ tenant }: { tenant: string }) {
  const current = board(tenant)
  return (
    <div className="grid gap-space-xlarge">
      <CreateFeedback current={current} />
      <FeedbackList current={current} />
    </div>
  )
}

function CreateFeedback({ current }: { current: Board }) {
  const create = useMutation(current.create)
  const form = useForm({
    defaultValues: { title: "" },
    validators: {
      onSubmit: current.input,
      onSubmitAsync: ({ value }) =>
        submitErrors(() => create.mutateAsync(value)),
    },
    onSubmit: ({ formApi }) => formApi.reset(),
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
      <form.Field name="title">
        {(field) => (
          <TextField field={field} label={question} autoComplete="off" />
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
        {(error) => <FormMessage error={error} />}
      </form.Subscribe>
      <div className="flex items-center gap-space-medium">
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button type="submit" disabled={submitting}>
              {submitting ? "Adding…" : "Add feedback"}
            </Button>
          )}
        </form.Subscribe>
        {/* New feedback has no votes, so it can land on a later page. */}
        <p
          role="status"
          className="min-w-0 truncate text-sm text-muted-foreground"
        >
          {create.data ? `Added “${create.data.title}”` : null}
        </p>
      </div>
    </form>
  )
}

function FeedbackList({ current }: { current: Board }) {
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage, error } =
    useSuspenseInfiniteQuery(current.list)
  const items = data.pages.flatMap((page) => page.data)

  if (items.length === 0) {
    return <EmptyState>No feedback yet. Add the first one above.</EmptyState>
  }
  return (
    <section aria-label="Feedback by votes" className="grid gap-space-medium">
      <ul className="divide-y border-y">
        {items.map(({ id, title, votes, createdAt }) => (
          <li
            key={id}
            className="flex items-baseline gap-space-medium py-space-medium"
          >
            <div className="grid min-w-0 flex-1 gap-space-xsmall">
              <span className="text-sm font-medium wrap-anywhere">{title}</span>
              <time
                dateTime={createdAt}
                className="text-xs text-muted-foreground"
              >
                {new Date(createdAt).toLocaleDateString(undefined, {
                  dateStyle: "medium",
                })}
              </time>
            </div>
            <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
              {votes.toLocaleString()} {votes === 1 ? "vote" : "votes"}
            </span>
          </li>
        ))}
      </ul>
      {error ? (
        <p role="alert" className="text-sm text-error">
          {error.message}
        </p>
      ) : null}
      {hasNextPage ? (
        <Button
          variant="outline"
          className="justify-self-center"
          disabled={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {isFetchingNextPage ? "Loading…" : "Load more"}
        </Button>
      ) : null}
    </section>
  )
}
