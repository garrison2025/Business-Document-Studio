// Explicit versioned entry point isolates mixed cached workspace modules.
import * as tracker from "./tracker-store.mjs";
const incompatible=()=>Error("Workspace files are from different versions. Reload the latest workspace; saved data has not been removed.");
export function openWorkspace(){return Promise.reject(incompatible())}
export function openWorkspaceV9(){
 if(tracker.workspaceDbVersion!==9||typeof tracker.openReplacementWorkspace!=="function")return Promise.reject(incompatible());
 return tracker.openReplacementWorkspace();
}
