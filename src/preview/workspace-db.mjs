// Refuse mixed cached modules instead of allowing older code to write the replacement schema.
import * as tracker from "./tracker-store.mjs";
export function openWorkspace(){
 if(tracker.workspaceDbVersion!==7||typeof tracker.openReplacementWorkspace!=="function")
  return Promise.reject(Error("Workspace files are from different versions. Reload the latest workspace; saved data has not been removed."));
 return tracker.openReplacementWorkspace();
}
