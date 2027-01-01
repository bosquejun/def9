// What a REST client needs to call the adapter. Runs in browsers, so nothing
// here may import the server runtime.
export {
  createRouteTable,
  type OperationRoute,
  type RestMethod,
  type RouteTable,
} from "./rest/routes.ts"
export { QueryInputError, writeQuery } from "./rest/query.ts"
export { upload, download } from "./transfers.ts"
