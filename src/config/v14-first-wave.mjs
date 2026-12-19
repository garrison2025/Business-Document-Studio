import {staffingRoute} from "../core/staffing-invoice.mjs";
import {propertyManagementRoute} from "../core/property-management-invoice.mjs";

// Explicitly approved English implementation. Inclusion here does not authorize site,
// search, sitemap, or ad rollout and does not change the frozen 70-route baseline.
export const firstWaveRoutes=Object.freeze([
 Object.freeze({id:"P71",path:staffingRoute.path,primaryIntent:"staffing agency invoice template",indexable:false}),
 Object.freeze({id:"P72",path:propertyManagementRoute.path,primaryIntent:"property management invoice template",indexable:false})
]);
