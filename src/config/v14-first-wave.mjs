import {eventPlannerInvoiceRoute} from "../core/event-planner-invoice.mjs";
import {pressureWashingInvoiceRoute} from "../core/pressure-washing-invoice.mjs";
import {interiorDesignPreviewMetadata} from "../public/interior-design-invoice-page.mjs";
import {veterinaryInvoiceRoute} from "../core/veterinary-invoice.mjs";
import {computerRepairRoute} from "../core/computer-repair-invoice.mjs";
import {commercialInvoiceRoute} from "../core/commercial-invoice.mjs";
import {lawFirmRoute} from "../core/law-firm-invoice.mjs";
import {bookkeeperRoute} from "../core/bookkeeper-invoice.mjs";
import {staffingRoute} from "../core/staffing-invoice.mjs";
import {propertyManagementRoute} from "../core/property-management-invoice.mjs";

// Explicitly approved English implementation. Inclusion here does not authorize site,
// search, sitemap, or ad rollout and does not change the frozen 70-route baseline.
export const firstWaveRoutes=Object.freeze([
 Object.freeze({id:"P71",path:staffingRoute.path,primaryIntent:"staffing agency invoice template",indexable:false}),
 Object.freeze({id:"P72",path:propertyManagementRoute.path,primaryIntent:"property management invoice template",indexable:false}),
 Object.freeze({id:"P73",path:bookkeeperRoute.path,primaryIntent:"bookkeeping invoice template",indexable:false}),
 Object.freeze({id:"P74",path:lawFirmRoute.path,primaryIntent:"law firm invoice template",indexable:false}),
 Object.freeze({id:"P75",path:commercialInvoiceRoute.path,primaryIntent:"commercial invoice template word",indexable:false}),
 Object.freeze({id:"P76",path:veterinaryInvoiceRoute.path,primaryIntent:"veterinary invoice template",indexable:false}),
 Object.freeze({id:"P77",path:computerRepairRoute.path,primaryIntent:"computer repair invoice template",indexable:false}),
 Object.freeze({id:"P78",path:eventPlannerInvoiceRoute.path,primaryIntent:"event planner invoice template",indexable:false}),
 Object.freeze({id:"P79",path:pressureWashingInvoiceRoute.path,primaryIntent:"pressure washing invoice template",indexable:false}),
 interiorDesignPreviewMetadata
]);
