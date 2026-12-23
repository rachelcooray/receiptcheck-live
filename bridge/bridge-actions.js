// The reads any agentic site may call. Each one only computes on what it is given and
// keeps nothing, so every origin is allowed.
import { SHARED } from "../js/shared-actions.js";

export function registerActions(actions) {
  for (const action of SHARED) actions.register({ ...action, availability: "bridge", callerOrigins: ["*"] });
}
