import { error } from "@def9/core"

/** Errors that operations of more than one feature can return. */
export const sharedErrors = {
  BILLING_NOT_SET_UP: error({
    kind: "unavailable",
    message: "This app can't take payments yet.",
  }),
  PROVIDER_UNAVAILABLE: error({
    kind: "unavailable",
    message: "The payment service didn't answer as expected. Try again soon.",
  }),
  MANAGE_REQUIRED: error({
    kind: "forbidden",
    message: "You need permission to manage this organization's billing.",
  }),
  SIGN_IN_REQUIRED: error({
    kind: "forbidden",
    message: "Only a signed-in person can do this, not an API key.",
  }),
  NO_SUBSCRIPTION: error({
    kind: "conflict",
    message: "There is no subscription to change.",
  }),
  CUSTOMER_NOT_FOUND: error({
    kind: "not_found",
    message: "No customer has this ID.",
  }),
  INVOICE_NOT_FOUND: error({
    kind: "not_found",
    message: "No invoice has this ID.",
  }),
}
