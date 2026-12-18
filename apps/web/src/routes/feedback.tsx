import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { useForm } from "@tanstack/react-form"
import { useMutation, useSuspenseInfiniteQuery } from "@tanstack/react-query"

import { TextField } from "@/components/text-field.tsx"
import { api, q } from "@/lib/api.ts"
import { submitErrors } from "@/lib/submit.ts"

export const feedbackList = q.feedback.listTopFeedbacks.infiniteQueryOptions({
  limit: 10,
})

export function FeedbackPage() {
  return (
    <div className="grid gap-space-xlarge">
      <h1 className="text-2xl font-semibold tracking-tight">Feedback</h1>
      <CreateFeedback />
      <FeedbackList />
    </div>
  )
}

function CreateFeedback() {
  const create = useMutation(q.feedback.createFeedback.mutationOptions())
  const form = useForm({
    defaultValues: { title: "" },
    validators: {
      onSubmit: api.feedback.createFeedback.definition.input,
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
          <TextField
            field={field}
            label="What should we improve?"
            autoComplete="off"
          />
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
        {(error) => <FormMessage error={error} />}
      </form.Subscribe>
      <div className="flex items-center gap-space-medium">
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button type="submit" size="lg" disabled={submitting}>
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

function FeedbackList() {
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage, error } =
    useSuspenseInfiniteQuery(feedbackList)
  const items = data.pages.flatMap((page) => page.data)

  if (items.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No feedback yet. Add the first one above.
      </p>
    )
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
