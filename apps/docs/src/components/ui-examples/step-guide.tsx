"use client"
import { StepGuide } from "@def9/ui/components/step-guide"
export default function Example() {
  return (
    <StepGuide
      label="Connect your domain"
      defaultValue="record"
      steps={[
        {
          value: "domain",
          title: "Domain",
          status: "Done",
          state: "done",
          content: <p>You added example.com.</p>,
        },
        {
          value: "record",
          title: "DNS record",
          status: "To do",
          state: "current",
          content: <p>Add the record at the company that sold the domain.</p>,
        },
        {
          value: "check",
          title: "Check",
          status: "Waiting",
          content: <p>This starts once the record is there.</p>,
        },
      ]}
    />
  )
}
